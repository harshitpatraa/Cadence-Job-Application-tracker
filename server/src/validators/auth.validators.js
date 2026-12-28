import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);

export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use 72 characters or fewer') // bcrypt ignores anything past 72 bytes
  .regex(/[a-zA-Z]/, 'Include at least one letter')
  .regex(/\d/, 'Include at least one number');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email,
  password,
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(72),
});

// A reset token is 32 random bytes in base64url. Checking the shape first avoids a database lookup for junk.
const resetToken = z.string().regex(/^[A-Za-z0-9_-]{32,100}$/, 'This reset link is not valid');

export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ token: resetToken, password });
export const checkResetTokenSchema = z.object({ token: resetToken });
