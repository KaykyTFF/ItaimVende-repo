import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import prisma from '../../config/prisma.js';
import { ENV } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { logSecurityEvent } from '../../utils/security-logger.js';

export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

export function hashOpaqueToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      id: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
      tv: Number(user.tokenVersion || 0),
      jti: crypto.randomUUID(),
    },
    ENV.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: ENV.JWT_EXPIRES_IN,
    }
  );
}

export async function createRefreshToken(userId, existingFamilyId = null) {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashOpaqueToken(rawToken);
  const familyId = existingFamilyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash,
      familyId,
      expiresAt,
    },
  });

  return { refreshToken: rawToken, familyId, expiresAt };
}

export async function rotateRefreshToken(rawToken, reqMeta = {}) {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new AppError('Refresh token nao informado.', 401, 'REFRESH_TOKEN_MISSING');
  }

  const tokenHash = hashOpaqueToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          status: true,
          tokenVersion: true,
        },
      },
    },
  });

  if (!stored) {
    logSecurityEvent('REFRESH_TOKEN_INVALID', { ip: reqMeta.ip });
    throw new AppError('Sessao invalida. Faca login novamente.', 401, 'REFRESH_TOKEN_INVALID');
  }

  // Deteccao de reuso: token ja revogado foi reapresentado -> revoga toda a familia!
  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await prisma.user.update({
      where: { id: stored.userId },
      data: { tokenVersion: { increment: 1 } },
    }).catch(() => {});
    logSecurityEvent('REFRESH_TOKEN_REUSED', { userId: stored.userId, familyId: stored.familyId, ip: reqMeta.ip });
    throw new AppError('Tentativa de reuso de refresh token detectada. Sessao encerrada por seguranca.', 401, 'REFRESH_TOKEN_REUSED');
  }

  if (stored.expiresAt <= new Date()) {
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });
    throw new AppError('Refresh token expirado. Faca login novamente.', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  if (!stored.user || stored.user.status === 'BANNED' || stored.user.status === 'SUSPENDED') {
    throw new AppError('Conta suspensa ou indisponivel.', 403, 'ACCOUNT_SUSPENDED');
  }

  const newRaw = crypto.randomBytes(48).toString('hex');
  const newHash = hashOpaqueToken(newRaw);
  const newExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: {
        revokedAt: new Date(),
        replacedByTokenHash: newHash,
      },
    }),
    prisma.refreshToken.create({
      data: {
        userId: stored.userId,
        tokenHash: newHash,
        familyId: stored.familyId,
        expiresAt: newExpiresAt,
      },
    }),
  ]);

  const accessToken = signAccessToken(stored.user);
  return { accessToken, refreshToken: newRaw, user: stored.user };
}

export async function revokeUserSession({ userId = null, refreshToken = null }) {
  if (refreshToken) {
    const tokenHash = hashOpaqueToken(refreshToken);
    const found = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (found) {
      await prisma.refreshToken.updateMany({
        where: { familyId: found.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      userId = userId || found.userId;
    }
  }

  if (userId) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    }).catch(() => {});
  }
}
