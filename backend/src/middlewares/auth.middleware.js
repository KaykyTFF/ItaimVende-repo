import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';
import prisma from '../config/prisma.js';
import { logSecurityEvent } from '../utils/security-logger.js';

/**
 * Middleware para validar o token JWT (algoritmo HS256 fixo + revogacao por tokenVersion)
 * e injetar o usuario na requisicao.
 */
export async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      message: 'Acesso não autorizado. Token não informado.',
    });
  }

  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ['HS256'],
    });

    // Busca dados atualizados do usuário no banco
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId || decoded.id },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        role: true,
        status: true,
        tokenVersion: true,
        city: true,
        neighborhood: true,
        phone: true,
        avatar: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        code: 'USER_NOT_FOUND',
        message: 'Usuário associado ao token não encontrado.',
      });
    }

    // Verifica se a sessao foi revogada no servidor (logout ou deteccao de reuso de refresh token)
    if (typeof decoded.tv === 'number' && decoded.tv !== Number(user.tokenVersion || 0)) {
      logSecurityEvent('ACCESS_REVOKED_TOKEN', { userId: user.id, path: req.originalUrl, ip: req.ip });
      return res.status(401).json({
        success: false,
        code: 'TOKEN_REVOKED',
        message: 'Sessão encerrada. Por favor, faça login novamente.',
      });
    }

    if (user.status === 'BANNED' || user.status === 'SUSPENDED') {
      logSecurityEvent('ACCESS_SUSPENDED_ACCOUNT', { userId: user.id, path: req.originalUrl, ip: req.ip });
      return res.status(403).json({
        success: false,
        code: 'ACCOUNT_SUSPENDED',
        message: 'Acesso negado. Esta conta foi suspensa ou desativada.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    const isExpired = error.name === 'TokenExpiredError';
    logSecurityEvent(isExpired ? 'AUTH_TOKEN_EXPIRED' : 'AUTH_TOKEN_INVALID', { path: req.originalUrl, ip: req.ip });
    return res.status(401).json({
      success: false,
      code: isExpired ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID',
      message: isExpired
        ? 'Sua sessão expirou por tempo limite. Por favor, faça login novamente.'
        : 'Token de autenticação inválido.',
    });
  }
}

/**
 * Middleware opcional de autenticação: anexa req.user se houver token válido, mas não bloqueia
 */
export async function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ['HS256'],
    });
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId || decoded.id },
      select: { id: true, name: true, email: true, role: true, tokenVersion: true, status: true },
    });
    if (
      user &&
      user.status === 'ACTIVE' &&
      (typeof decoded.tv !== 'number' || decoded.tv === Number(user.tokenVersion || 0))
    ) {
      req.user = user;
    }
  } catch (e) {
    // Continua sem usuário autenticado
  }
  next();
}

/**
 * Middleware para restringir por papéis (roles)
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED',
        message: 'Não autenticado.',
      });
    }
    if (!allowedRoles.includes(req.user.role)) {
      logSecurityEvent('ACCESS_DENIED_ROLE', {
        userId: req.user.id,
        role: req.user.role,
        requiredRoles: allowedRoles,
        path: req.originalUrl,
        ip: req.ip,
      });
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'Acesso negado. Permissão insuficiente.',
      });
    }
    next();
  };
}
