import { env, isProd } from '../config/env.js';
import { User } from '../models/User.js';
import { isEmailConfigured, sendMail } from '../services/mailer.js';
import { buildPasswordChangedEmail, buildResetEmail } from '../services/passwordEmails.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { clearAuthCookies, generateResetToken, hashToken } from '../utils/tokens.js';

// One reset email per account per minute, so the form cannot be used to flood someone's inbox.
const COOLDOWN_MS = 60 * 1000;

// The same answer whether or not the email belongs to an account, so nobody can use this to find out who has one.
const ASKED = { message: 'If an account exists for that email, we sent a link to reset the password.' };

const baseUrl = () => env.CLIENT_URL.replace(/\/$/, '');

const invalidToken = () =>
  ApiError.badRequest('This reset link is invalid or has expired. Request a new one.', {
    code: 'INVALID_RESET_TOKEN',
    errors: [{ field: 'token', message: 'This reset link is invalid or has expired.' }],
  });

/** Sends in the background, so the response time does not reveal whether an account exists. */
function deliverResetLink(user, token) {
  // The token travels in the URL fragment, which browsers never send to any server or in a Referer header.
  const link = `${baseUrl()}/reset-password#token=${token}`;

  if (isEmailConfigured()) {
    const email = buildResetEmail({ name: user.name, link, minutes: env.PASSWORD_RESET_TTL_MINUTES });
    sendMail({ to: user.email, ...email }).catch((err) => console.error(`Password reset email failed: ${err.message}`));
  } else if (!isProd) {
    // Local development without email: print the link so the flow can still be tried.
    console.log(`\n[dev] Email is not set up. Password reset link for ${user.email}:\n${link}\n`);
  } else {
    console.warn('A password reset was requested but email is not configured, so nothing was sent.');
  }
}

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordReset');

  if (user) {
    const last = user.passwordReset?.requestedAt?.getTime() ?? 0;
    if (Date.now() - last > COOLDOWN_MS) {
      const { token, tokenHash } = generateResetToken();
      const now = Date.now();
      user.passwordReset = {
        tokenHash,
        requestedAt: new Date(now),
        expiresAt: new Date(now + env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000), // replaces any earlier link
      };
      await user.save();
      deliverResetLink(user, token);
    }
  }

  res.json({ success: true, data: ASKED });
});

/** Lets the reset page tell someone their link is already dead before they type a new password. */
export const checkResetToken = asyncHandler(async (req, res) => {
  const valid = await User.exists({
    'passwordReset.tokenHash': hashToken(req.body.token),
    'passwordReset.expiresAt': { $gt: new Date() },
  });
  res.json({ success: true, data: { valid: Boolean(valid) } });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);
  const pending = () => ({ 'passwordReset.tokenHash': tokenHash, 'passwordReset.expiresAt': { $gt: new Date() } });

  // Check cheaply first, so junk tokens never cost a password hash.
  const user = await User.findOne(pending()).select('name email');
  if (!user) throw invalidToken();

  const passwordHash = await User.hashPassword(password);

  // Claim the link and change the password in one atomic step. The filter only matches while the link is still
  // pending, so if two requests race, exactly one of them changes anything.
  const claimed = await User.updateOne(
    { _id: user._id, ...pending() },
    { $set: { passwordHash, refreshTokens: [] }, $unset: { passwordReset: '' } } // refreshTokens: [] signs out every device
  );
  if (claimed.modifiedCount !== 1) throw invalidToken();

  clearAuthCookies(res); // also sign out the browser that was used, if it had a session

  if (isEmailConfigured()) {
    const email = buildPasswordChangedEmail({ name: user.name, loginUrl: `${baseUrl()}/login` });
    sendMail({ to: user.email, ...email }).catch((err) => console.error(`Password changed email failed: ${err.message}`));
  }

  res.json({ success: true, data: { message: 'Your password was updated. Sign in with the new one.' } });
});
