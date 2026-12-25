import { registerUser, loginUser, googleAuthUser } from '../../services/auth/index.js';
import { rotateRefreshToken, revokeUserSession } from '../../services/auth/auth.token.service.js';
import {
  parseCookies,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
  clearRefreshCookie,
  setCsrfCookie,
  clearCsrfCookie,
} from '../../utils/cookies.js';
import { logSecurityEvent } from '../../utils/security-logger.js';

export async function register(req, res, next) {
  try {
    const result = await registerUser(req.body);
    if (result.refreshToken) {
      setRefreshCookie(res, result.refreshToken);
    }
    const csrfToken = setCsrfCookie(res);
    const { refreshToken: _rt, ...safeResult } = result;
    res.status(201).json({
      success: true,
      message: 'Usuário cadastrado com sucesso!',
      ...safeResult,
      csrfToken,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser(req.body, { ip: req.ip });
    if (result.refreshToken) {
      setRefreshCookie(res, result.refreshToken);
    }
    const csrfToken = setCsrfCookie(res);
    const { refreshToken: _rt, ...safeResult } = result;
    res.status(200).json({
      success: true,
      message: 'Login realizado com sucesso!',
      ...safeResult,
      csrfToken,
    });
  } catch (error) {
    next(error);
  }
}

export async function googleAuth(req, res, next) {
  try {
    const result = await googleAuthUser(req.body);
    if (result.refreshToken) {
      setRefreshCookie(res, result.refreshToken);
    }
    const csrfToken = setCsrfCookie(res);
    const { refreshToken: _rt, ...safeResult } = result;
    res.status(200).json({
      success: true,
      message: result.isNewUser
        ? 'Cadastro realizado com sucesso via Google!'
        : 'Login realizado com sucesso via Google!',
      ...safeResult,
      csrfToken,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCsrfToken(req, res) {
  const csrfToken = setCsrfCookie(res);
  res.status(200).json({
    success: true,
    csrfToken,
  });
}

export async function refresh(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const incomingToken = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;
    const rotated = await rotateRefreshToken(incomingToken, { ip: req.ip });
    setRefreshCookie(res, rotated.refreshToken);
    const csrfToken = setCsrfCookie(res);
    res.status(200).json({
      success: true,
      token: rotated.accessToken,
      csrfToken,
    });
  } catch (error) {
    clearRefreshCookie(res);
    next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const refreshToken = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken || null;
    await revokeUserSession({
      userId: req.user?.id || null,
      refreshToken,
    });
    clearRefreshCookie(res);
    clearCsrfCookie(res);
    logSecurityEvent('USER_LOGOUT', { userId: req.user?.id || null, ip: req.ip });
    res.status(200).json({
      success: true,
      message: 'Sessão encerrada com sucesso.',
    });
  } catch (error) {
    next(error);
  }
}
