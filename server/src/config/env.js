import 'dotenv/config';
import { z } from 'zod';

// Empty values in .env (for example `SMTP_HOST=`) count as "not set".
const blank = (schema) => z.preprocess((v) => (v === '' ? undefined : v), schema);

const validTimeZone = (tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(7),

  // Rate limits (requests per 15 minutes per IP) and how many reverse proxies sit in front of the API.
  AUTH_RATE_LIMIT_MAX: blank(z.coerce.number().int().min(1).default(20)),
  API_RATE_LIMIT_MAX: blank(z.coerce.number().int().min(1).default(300)),
  PASSWORD_RESET_RATE_LIMIT_MAX: blank(z.coerce.number().int().min(1).default(10)),
  PASSWORD_RESET_TTL_MINUTES: blank(z.coerce.number().int().min(5).max(1440).default(30)),
  RESUME_RATE_LIMIT_MAX: blank(z.coerce.number().int().min(1).default(30)),
  TRUST_PROXY: blank(z.coerce.number().int().min(0).default(1)),

  // Email reminders are optional. Without SMTP settings the app works and reminders stay off.
  SMTP_HOST: blank(z.string().optional()),
  SMTP_PORT: blank(z.coerce.number().default(587)),
  SMTP_USER: blank(z.string().optional()),
  SMTP_PASS: blank(z.string().optional()),
  EMAIL_FROM: blank(z.string().optional()),
  REMINDERS_ENABLED: blank(z.enum(['true', 'false']).default('true')).transform((v) => v === 'true'),
  REMINDER_TIMEZONE: blank(z.string().default('Asia/Kolkata')).refine(validTimeZone, 'REMINDER_TIMEZONE must be a valid IANA timezone'),
  FOLLOW_UP_HOUR: blank(z.coerce.number().int().min(0).max(23).default(8)),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
