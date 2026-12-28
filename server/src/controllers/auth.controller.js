import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  hashToken,
  refreshExpiryDate,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.js';

const MAX_SESSIONS = 5;

// Compared against when the email is unknown, so response time doesn't reveal which emails exist.
const DUMMY_HASH = await bcrypt.hash('not-a-real-password', 12);

/** Issues a fresh access/refresh pair and persists the refresh token hash. */
async function startSession(user, req, res) {
  const accessToken = signAccessToken(user.id);
  const refreshToken = signRefreshToken(user.id);

  const now = new Date();
  const active = (user.refreshTokens || []).filter((t) => t.expiresAt > now);
  active.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: refreshExpiryDate(),
    userAgent: (req.get('user-agent') || '').slice(0, 200),
  });
  user.refreshTokens = active.slice(-MAX_SESSIONS); // keep the newest sessions only
  await user.save();

  setAuthCookies(res, { accessToken, refreshToken });
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (await User.exists({ email })) {
    throw ApiError.conflict('An account with this email already exists', {
      code: 'EMAIL_TAKEN',
      errors: [{ field: 'email', message: 'An account with this email already exists' }],
    });
  }

  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, passwordHash });
  await startSession(user, req, res);

  res.status(201).json({ success: true, data: { user } });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash +refreshTokens +passwordReset');
  const valid = user
    ? await user.verifyPassword(password)
    : await bcrypt.compare(password, DUMMY_HASH).then(() => false);

  if (!user || !valid) {
    throw ApiError.unauthorized('Incorrect email or password', { code: 'INVALID_CREDENTIALS' });
  }

  user.passwordReset = undefined; // they remembered it, so an emailed reset link should stop working
  await startSession(user, req, res);
  res.json({ success: true, data: { user } });
});

/**
 * Rotates the refresh token. If a token that was already rotated is presented again,
 * assume it was stolen and revoke every session for that user.
 */
export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized('Sign in to continue', { code: 'NO_REFRESH_TOKEN' });

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    clearAuthCookies(res);
    throw ApiError.unauthorized('Session expired. Sign in again.', { code: 'REFRESH_INVALID' });
  }

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) {
    clearAuthCookies(res);
    throw ApiError.unauthorized('Account no longer exists', { code: 'USER_NOT_FOUND' });
  }

  const hash = hashToken(token);
  const known = user.refreshTokens.find((t) => t.tokenHash === hash && t.expiresAt > new Date());

  if (!known) {
    user.refreshTokens = [];
    await user.save();
    clearAuthCookies(res);
    throw ApiError.unauthorized('Session expired. Sign in again.', { code: 'REFRESH_REUSED' });
  }

  user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== hash);
  await startSession(user, req, res);

  res.json({ success: true, data: { user } });
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];

  if (token) {
    let userId = null;
    try {
      userId = verifyRefreshToken(token).sub;
    } catch {
      // Token already invalid or expired; clearing the cookies below is enough.
    }

    if (userId) {
      try {
        const hash = hashToken(token);
        const user = await User.findById(userId).select('+refreshTokens');
        if (user) {
          user.refreshTokens = user.refreshTokens.filter((t) => t.tokenHash !== hash);
          await user.save();
        }
      } catch (err) {
        // The person still gets signed out in this browser; the failure is logged so it is not silent.
        console.error('Could not revoke refresh token on logout:', err.message);
      }
    }
  }

  clearAuthCookies(res);
  res.json({ success: true, data: { message: 'Signed out' } });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});
