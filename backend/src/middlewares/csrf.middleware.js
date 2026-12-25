import crypto from 'crypto';
import { ENV } from '../config/env.js';
import { parseCookies, CSRF_COOKIE_NAME } from '../utils/cookies.js';
import { logSecurityEvent } from '../utils/security-logger.js';

function safeEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (ENV.CORS_ORIGIN === '*') return false;
  const allowed = ENV.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  return allowed.includes(origin);
}

/**
 * Protecao CSRF (Double Submit Cookie + verificacao de Origin).
 * Exige que header X-CSRF-Token (ou campo _csrf) coincida com o cookie itaim_csrf.
 */
export function csrfProtection(req, res, next) {
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    return next();
  }

  // Valida Origin quando enviado pelo navegador
  const origin = req.headers.origin;
  if (origin && !isOriginAllowed(origin)) {
    logSecurityEvent('CSRF_BLOCKED_ORIGIN', { path: req.originalUrl, origin, ip: req.ip });
    return res.status(403).json({
      success: false,
      code: 'CSRF_INVALID_ORIGIN',
      message: 'Requisicao bloqueada pela protecao contra CSRF (origem invalida).',
    });
  }

  const cookies = parseCookies(req);
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = req.headers['x-csrf-token'] || req.body?._csrf;

  if (!cookieToken || !headerToken || !safeEquals(String(cookieToken), String(headerToken))) {
    logSecurityEvent('CSRF_BLOCKED_TOKEN', { path: req.originalUrl, ip: req.ip });
    return res.status(403).json({
      success: false,
      code: 'CSRF_INVALID_TOKEN',
      message: 'Requisicao bloqueada pela protecao contra CSRF (token ausente ou invalido).',
    });
  }

  return next();
}
