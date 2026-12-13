import { env } from '../config/env.js';
import { isEmailConfigured, sendMail } from '../services/mailer.js';
import { runReminders } from '../services/reminders.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const view = (user) => ({
  reminders: {
    enabled: user.settings.reminders.enabled,
    followUps: user.settings.reminders.followUps,
    interviews: user.settings.reminders.interviews,
    interviewLeadHours: user.settings.reminders.interviewLeadHours,
  },
  emailConfigured: isEmailConfigured(),
  remindersEnabledOnServer: env.REMINDERS_ENABLED,
  timeZone: env.REMINDER_TIMEZONE,
  followUpHour: env.FOLLOW_UP_HOUR,
});

export const getSettings = asyncHandler(async (req, res) => {
  res.json({ success: true, data: view(req.user) });
});

export const updateSettings = asyncHandler(async (req, res) => {
  for (const [key, value] of Object.entries(req.body.reminders)) {
    req.user.set(`settings.reminders.${key}`, value);
  }
  await req.user.save();
  res.json({ success: true, data: view(req.user) });
});

export const sendTestEmail = asyncHandler(async (req, res) => {
  await sendMail({
    to: req.user.email,
    subject: 'Cadence test email',
    text: 'Email reminders are working. You will get a message like this when an interview is coming up or a follow-up is due.',
    html: '<p style="font-family:Arial,sans-serif">Email reminders are working. You will get a message like this when an interview is coming up or a follow-up is due.</p>',
  }).catch((err) => {
    if (err instanceof ApiError) throw err;
    throw new ApiError(502, 'The email server rejected the message. Check your SMTP settings.', { code: 'EMAIL_SEND_FAILED' });
  });
  res.json({ success: true, data: { sentTo: req.user.email } });
});

export const runRemindersNow = asyncHandler(async (req, res) => {
  if (!isEmailConfigured()) {
    throw new ApiError(503, 'Email is not set up on the server yet', { code: 'EMAIL_NOT_CONFIGURED' });
  }
  const result = await runReminders({ userId: req.user._id, force: true });
  res.json({ success: true, data: result });
});
