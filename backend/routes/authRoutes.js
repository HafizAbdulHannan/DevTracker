import { Router } from 'express';
import {
  deactivateAccount,
  deleteAccount,
  getMe,
  login,
  logoutAllSessions,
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

router.post('/signup', signupLimiter, signup);
router.post('/login', loginLimiter, login);
router.get('/me', requireAuth, getMe);
router.patch('/profile', requireAuth, updateProfile);
router.post('/logout-all', requireAuth, logoutAllSessions);
router.post('/deactivate', requireAuth, deactivateAccount);
router.delete('/account', requireAuth, deleteAccount);

export default router;
