import { Router } from 'express';
import {
  deactivateAccount,
  deleteAccount,
  exportUserData,
  getMe,
  login,
  logoutAllSessions,
  requestPasswordReset,
  resetPasswordWithOtp,
  signup,
  updateProfile,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();

const signupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many signup attempts. Please wait a few minutes and try again.',
});

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 12,
  message: 'Too many login attempts. Please wait a few minutes and try again.',
});

const resetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: 'Too many password reset requests. Please wait a few minutes.',
});

router.post('/signup', signupLimiter, signup);
router.post('/login', loginLimiter, login);
router.post('/forgot-password', resetLimiter, requestPasswordReset);
router.post('/reset-password', resetLimiter, resetPasswordWithOtp);
router.get('/me', requireAuth, getMe);
router.get('/export-data', requireAuth, exportUserData);
router.patch('/profile', requireAuth, updateProfile);
router.post('/logout-all', requireAuth, logoutAllSessions);
router.post('/deactivate', requireAuth, deactivateAccount);
router.delete('/account', requireAuth, deleteAccount);

export default router;
