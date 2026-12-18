import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth, requireCsrfOrigin } from '../../middleware/auth.js';
import { createRateLimiter } from '../../middleware/rateLimiter.js';
import {
  changePassword,
  getMe,
  login,
  logout,
  register,
  updateProfile,
} from './auth.controller.js';

const authRouter = Router();

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: env.NODE_ENV === 'test' ? 500 : 25,
  keyPrefix: 'auth',
});

authRouter.post('/register', requireCsrfOrigin, authRateLimiter, register);
authRouter.post('/login', requireCsrfOrigin, authRateLimiter, login);
authRouter.post('/logout', requireAuth, requireCsrfOrigin, logout);
authRouter.post('/logout-all', requireAuth, requireCsrfOrigin, logout);
authRouter.get('/me', requireAuth, getMe);
authRouter.patch('/profile', requireAuth, requireCsrfOrigin, updateProfile);
authRouter.post('/change-password', requireAuth, requireCsrfOrigin, authRateLimiter, changePassword);

export { authRouter };
