import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import prisma from '../../config/prisma.js';
import { AppError } from '../../utils/errors.js';
import { enviarEmailBoasVindas } from '../email/email.service.js';
import { calcularStatusUsername } from './auth.profile.service.js';
import { signAccessToken, createRefreshToken } from './auth.token.service.js';
import { logSecurityEvent } from '../../utils/security-logger.js';

// Bloqueio temporario por e-mail contra forca bruta (OWASP A07:2025)
const loginAttempts = new Map();
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function checkAccountLockout(emailNormalized) {
  const entry = loginAttempts.get(emailNormalized);
  if (!entry) return;
  if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
    throw new AppError('Muitas tentativas de login. Conta temporariamente bloqueada por 15 minutos.', 429, 'ACCOUNT_LOCKED');
  }
  if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
    loginAttempts.delete(emailNormalized);
  }
}

function recordFailedLogin(emailNormalized, ip) {
  const current = loginAttempts.get(emailNormalized) || { count: 0, lockedUntil: 0 };
  current.count += 1;
  if (current.count >= MAX_LOGIN_ATTEMPTS) {
    current.lockedUntil = Date.now() + LOCKOUT_MS;
    logSecurityEvent('LOGIN_LOCKOUT', { email: emailNormalized, ip, attempts: current.count });
  } else {
    logSecurityEvent('LOGIN_FAILED', { email: emailNormalized, ip, attempts: current.count });
  }
  loginAttempts.set(emailNormalized, current);
}

function clearFailedLogin(emailNormalized) {
  loginAttempts.delete(emailNormalized);
}

/**
 * Registra novo usuário no sistema com hashing seguro de senha
 */
export async function registerUser({ name, username, email, password, phone, city, state, neighborhood, postalCode, role }) {
  const emailNormalized = email.toLowerCase().trim();
  const userExplicitUsername = Boolean(username && username.trim());
  let usernameCandidate = userExplicitUsername
    ? username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    : emailNormalized.split('@')[0].replace(/[^a-z0-9_]/g, '');

  if (!usernameCandidate || usernameCandidate.length < 3) {
    usernameCandidate = `user_${Date.now().toString(36)}`;
  }

  // Verifica duplicação de e-mail primeiro
  const existingEmail = await prisma.user.findUnique({
    where: { email: emailNormalized },
  });

  if (existingEmail) {
    throw new AppError('Já existe um cadastro com este e-mail.', 409);
  }

  // Verifica duplicação de username
  let existingUsername = await prisma.user.findUnique({
    where: { username: usernameCandidate },
  });

  if (existingUsername) {
    if (userExplicitUsername) {
      throw new AppError('Este nome de usuário já está em uso. Por favor, escolha outro.', 409);
    } else {
      usernameCandidate = `${usernameCandidate}_${Math.floor(100 + Math.random() * 900)}`;
    }
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const normalizedRole = ['SELLER', 'BUYER'].includes((role || '').toUpperCase())
    ? role.toUpperCase()
    : 'BUYER';

  const newUser = await prisma.user.create({
    data: {
      name: name.trim(),
      username: usernameCandidate,
      email: emailNormalized,
      password: hashedPassword,
      phone: phone ? phone.trim() : null,
      city: city ? city.trim() : '',
      state: state ? state.trim().toUpperCase() : '',
      neighborhood: neighborhood && neighborhood.trim() ? neighborhood.trim() : null,
      postalCode: postalCode ? postalCode.trim() : null,
      role: normalizedRole,
      status: 'ACTIVE',
    },
    select: {
      id: true,
      name: true,
      username: true,
      email: true,
      role: true,
      city: true,
      neighborhood: true,
      phone: true,
      avatar: true,
      isVerified: true,
      ratingAverage: true,
      createdAt: true,
      usernameLastChangedAt: true,
      tokenVersion: true,
    },
  });

  // Cria automaticamente o endereço cadastrado da conta como endereço principal
  if (city || neighborhood || postalCode) {
    await prisma.address.create({
      data: {
        userId: newUser.id,
        nickname: 'Principal',
        street: '',
        neighborhood: neighborhood && neighborhood.trim() ? neighborhood.trim() : 'Centro',
        city: city && city.trim() ? city.trim() : 'Paulistana',
        state: state && state.trim() ? state.trim().toUpperCase() : 'PI',
        postalCode: postalCode && postalCode.trim() ? postalCode.trim() : null,
        isDefault: true,
      },
    }).catch((err) => {
      console.warn('[Register] Falha ao criar endereço inicial:', err.message);
    });
  }

  // Dispara e-mail de boas-vindas de forma assíncrona para o novo usuário
  enviarEmailBoasVindas({ to: newUser.email, name: newUser.name }).catch((err) => {
    console.warn('[Register] Falha ao despachar e-mail de boas-vindas:', err.message);
  });

  const token = signAccessToken(newUser);
  const { refreshToken } = await createRefreshToken(newUser.id);

  logSecurityEvent('USER_REGISTERED', { userId: newUser.id, role: newUser.role });

  const { tokenVersion: _tv, ...safeNewUser } = newUser;
  return { user: { ...safeNewUser, ...calcularStatusUsername(newUser.usernameLastChangedAt) }, token, refreshToken };
}

/**
 * Autentica ou cadastra usuário via Google Sign-In (OAuth2 / Identity Services)
 */
export async function googleAuthUser({ credential, idToken, email, name, avatar, googleId }) {
  let resolvedEmail = (email || '').trim().toLowerCase();
  let resolvedName = (name || '').trim();
  let resolvedAvatar = avatar || null;

  // Se recebemos um token de credencial JWT do Google Identity Services
  const rawToken = credential || idToken;
  if (rawToken && typeof rawToken === 'string') {
    try {
      const decoded = jwt.decode(rawToken);
      if (decoded && typeof decoded === 'object') {
        if (decoded.email) resolvedEmail = decoded.email.trim().toLowerCase();
        if (decoded.name) resolvedName = decoded.name.trim();
        if (decoded.picture) resolvedAvatar = decoded.picture;
      }
    } catch (err) {
      console.warn('[GoogleAuth] Falha ao decodificar token do Google:', err.message);
    }
  }

  if (!resolvedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
    throw new AppError('E-mail da conta Google não informado ou inválido.', 400);
  }

  // Busca se já existe cadastro com este e-mail
  let user = await prisma.user.findUnique({
    where: { email: resolvedEmail },
  });

  let isNewUser = false;

  if (user) {
    if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
      throw new AppError('Esta conta está suspensa ou desativada temporariamente.', 403);
    }

    // Se o usuário existir, atualiza data de login e verificação
    const updateData = {
      lastLoginAt: new Date(),
    };
    if (!user.isVerified) {
      updateData.isVerified = true;
      updateData.emailVerifiedAt = new Date();
    }
    if ((!user.avatar || user.avatar.includes('icon-user')) && resolvedAvatar) {
      updateData.avatar = resolvedAvatar;
    }

    user = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
    });
  } else {
    // Cria novo usuário via Google
    isNewUser = true;

    let usernameCandidate = resolvedEmail.split('@')[0].replace(/[^a-z0-9_]/g, '');
    if (!usernameCandidate || usernameCandidate.length < 3) {
      usernameCandidate = `user_${Date.now().toString(36)}`;
    }

    const existingUsername = await prisma.user.findUnique({
      where: { username: usernameCandidate },
    });
    if (existingUsername) {
      usernameCandidate = `${usernameCandidate}_${Math.floor(100 + Math.random() * 900)}`;
    }

    // Gera senha segura aleatória com hash bcrypt (compatibilidade total com o modelo)
    const randomSecret = crypto.randomUUID() + Math.random().toString(36);
    const hashedPassword = await bcrypt.hash(randomSecret, 10);

    user = await prisma.user.create({
      data: {
        name: resolvedName || resolvedEmail.split('@')[0],
        username: usernameCandidate,
        email: resolvedEmail,
        password: hashedPassword,
        avatar: resolvedAvatar || 'assets/images/icon-user.png',
        city: '',
        state: '',
        neighborhood: null,
        role: 'BUYER',
        status: 'ACTIVE',
        isVerified: true,
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
      },
    });

    // Dispara e-mail de boas-vindas
    enviarEmailBoasVindas({ to: user.email, name: user.name }).catch((err) => {
      console.warn('[GoogleAuth] Falha no disparo de e-mail de boas-vindas:', err.message);
    });
  }

  const token = signAccessToken(user);
  const { refreshToken } = await createRefreshToken(user.id);

  const safeUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    city: user.city,
    neighborhood: user.neighborhood,
    phone: user.phone,
    avatar: user.avatar,
    bio: user.bio,
    isVerified: user.isVerified,
    ratingAverage: Number(user.ratingCount) > 0 ? Number(user.ratingAverage) : 0,
    ratingCount: user.ratingCount,
    salesCount: user.salesCount || 0,
    createdAt: user.createdAt,
    ...calcularStatusUsername(user.usernameLastChangedAt),
  };

  return { user: safeUser, token, refreshToken, isNewUser };
}

/**
 * Autentica usuário, valida credenciais com bcrypt e emite JWT curto + Refresh Token rotativo
 */
export async function loginUser({ email, password }, reqMeta = {}) {
  const emailNormalized = email.toLowerCase().trim();

  checkAccountLockout(emailNormalized);

  const user = await prisma.user.findUnique({
    where: { email: emailNormalized },
  });

  if (!user) {
    recordFailedLogin(emailNormalized, reqMeta.ip);
    throw new AppError('E-mail ou senha incorretos.', 401);
  }

  // Valida a senha via bcrypt ANTES de verificar status para evitar enumeracao de contas suspensas
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    recordFailedLogin(emailNormalized, reqMeta.ip);
    throw new AppError('E-mail ou senha incorretos.', 401);
  }

  if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
    logSecurityEvent('LOGIN_BLOCKED_STATUS', { userId: user.id, status: user.status, ip: reqMeta.ip });
    throw new AppError('Esta conta está suspensa ou desativada temporariamente.', 403);
  }

  clearFailedLogin(emailNormalized);
  logSecurityEvent('LOGIN_SUCCESS', { userId: user.id, role: user.role, ip: reqMeta.ip });

  // Atualiza carimbo de último acesso de forma assíncrona
  prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  }).catch(() => {});

  const token = signAccessToken(user);
  const { refreshToken } = await createRefreshToken(user.id);

  const safeUser = {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    city: user.city,
    neighborhood: user.neighborhood,
    phone: user.phone,
    avatar: user.avatar,
    bio: user.bio,
    isVerified: user.isVerified,
    ratingAverage: Number(user.ratingCount) > 0 ? Number(user.ratingAverage) : 0,
    ratingCount: user.ratingCount,
    salesCount: user.salesCount || 0,
    createdAt: user.createdAt,
    ...calcularStatusUsername(user.usernameLastChangedAt),
  };

  return { user: safeUser, token, refreshToken };
}
