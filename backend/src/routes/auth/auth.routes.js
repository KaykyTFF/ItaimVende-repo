import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { ENV } from '../../config/env.js';
import { changeUsername } from '../../controllers/account/account.controller.js';
import { changeUsernameSchema } from '../../schemas/account/account.schema.js';
import {
  register,
  login,
  googleAuth,
  getCsrfToken,
  refresh,
  logout,
  getProfile,
  updateProfile,
  getPublicProfile,
  changePassword,
  deleteAccount,
  forgotPassword,
  verifyResetCode,
  resetPassword,
  checkUsername,
} from '../../controllers/auth/index.js';
import { authenticateToken, optionalAuth } from '../../middlewares/auth.middleware.js';
import { csrfProtection } from '../../middlewares/csrf.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  registerSchema,
  loginSchema,
  googleAuthSchema,
  updateProfileSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
} from '../../schemas/auth/index.js';

const router = Router();

// Proteção contra brute-force em autenticação: máximo 10 tentativas a cada 15 minutos por IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Muitas tentativas de acesso. Por favor, tente novamente em 15 minutos.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/config', (req, res) => {
  res.json({
    success: true,
    googleClientId: ENV.GOOGLE_CLIENT_ID || '573964082793-kor90ei9qbgnuh13i97crosid73uikh5.apps.googleusercontent.com',
  });
});

router.post('/register', authLimiter, validate(registerSchema), register);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/google', authLimiter, validate(googleAuthSchema), googleAuth);
router.get('/csrf-token', getCsrfToken);
router.post('/refresh', csrfProtection, refresh);
router.post('/logout', optionalAuth, logout);

// Recuperação e Redefinição de Senha (Pilar 1)
router.post('/forgot-password', authLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/verify-reset-code', authLimiter, validate(verifyResetCodeSchema), verifyResetCode);
router.post('/reset-password', authLimiter, validate(resetPasswordSchema), resetPassword);

router.get('/check-username', optionalAuth, checkUsername);
router.get('/me', authenticateToken, getProfile);
router.get('/profile', authenticateToken, getProfile);
router.get('/user/:id', getPublicProfile);
router.put('/me', authenticateToken, validate(updateProfileSchema), updateProfile);
router.put('/profile', authenticateToken, validate(updateProfileSchema), updateProfile);
router.patch('/username', authenticateToken, validate(changeUsernameSchema), changeUsername);
router.put('/password', authenticateToken, validate(changePasswordSchema), changePassword);
router.put('/change-password', authenticateToken, validate(changePasswordSchema), changePassword);
router.delete('/me', authenticateToken, deleteAccount);
router.delete('/profile', authenticateToken, deleteAccount);

export default router;
