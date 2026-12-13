import cron from 'node-cron';
import { env } from '../config/env.js';
import { isEmailConfigured } from '../services/mailer.js';
import { runReminders } from '../services/reminders.js';

/** Checks for due reminders at the top of every hour. Returns the task so it can be stopped on shutdown. */
export function startReminderJob() {
  if (!env.REMINDERS_ENABLED) {
    console.log('Reminders are turned off (REMINDERS_ENABLED=false)');
    return null;
  }
  if (!isEmailConfigured()) {
    console.log('Reminders are off: add SMTP settings to .env to enable email');
    return null;
  }

  let running = false; // never let two runs overlap
  const task = cron.schedule(
    '0 * * * *',
    async () => {
      if (running) return;
      running = true;
      try {
        const result = await runReminders();
        if (result.emails || result.failed) console.log('Reminder run:', result);
      } catch (err) {
        console.error('Reminder run failed:', err.message);
      } finally {
        running = false;
      }
    },
    { timezone: env.REMINDER_TIMEZONE }
  );

  console.log(`Reminder job scheduled hourly (${env.REMINDER_TIMEZONE})`);
  return task;
}
