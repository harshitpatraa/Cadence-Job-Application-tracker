import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const message = (text) => ({ success: false, code: 'RATE_LIMITED', message: text });

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.API_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many requests. Try again in a few minutes.'),
});

// Stricter limit on credential endpoints to slow down brute-force attempts.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many attempts. Try again in 15 minutes.'),
});

// Reading a PDF or Word file takes real CPU, so resume checks get their own limit.
export const resumeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.RESUME_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many resume checks. Try again in a few minutes.'),
});

// Password reset sends email and can be used to guess tokens, so it has its own strict limit.
export const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.PASSWORD_RESET_RATE_LIMIT_MAX,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many password reset attempts. Try again in a few minutes.'),
});
