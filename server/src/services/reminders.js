import { env } from '../config/env.js';
import { ACTIVE_STATUSES } from '../constants/application.js';
import { Application } from '../models/Application.js';
import { Interview } from '../models/Interview.js';
import { User } from '../models/User.js';
import { buildDigest, groupByUser, hourInTimezone, needsFollowUpReminder, withinLead } from './reminderLogic.js';
import { sendMail } from './mailer.js';

const HOUR = 60 * 60 * 1000;
const MAX_LEAD_HOURS = 72; // matches the largest lead time a person can choose
const FOLLOW_UP_WINDOW_DAYS = 14; // do not dredge up follow-ups that went stale long ago

/**
 * Sends one email per person covering interviews starting soon and follow-ups that have come due.
 * Each item is emailed once: it is marked as sent only after the email goes out, so a failed send retries.
 *
 * - `userId` limits the run to one person (used by "Send my reminders now").
 * - `force` skips the time-of-day rule for follow-ups.
 */
export async function runReminders({ now = new Date(), userId = null, force = false } = {}) {
  const scope = userId ? { user: userId } : {};
  const includeFollowUps = force || hourInTimezone(now, env.REMINDER_TIMEZONE) >= env.FOLLOW_UP_HOUR;

  const [interviews, followUps] = await Promise.all([
    Interview.find({
      ...scope,
      status: 'Scheduled',
      reminderSentAt: null,
      scheduledAt: { $gt: now, $lte: new Date(now.getTime() + MAX_LEAD_HOURS * HOUR) },
    }).populate('application', 'company role'),
    includeFollowUps
      ? Application.find({
          ...scope,
          status: { $in: ACTIVE_STATUSES },
          followUpDate: { $lte: now, $gte: new Date(now.getTime() - FOLLOW_UP_WINDOW_DAYS * 24 * HOUR) },
        }).then((list) => list.filter(needsFollowUpReminder)) // the window is small, so filtering here is cheap
      : [],
  ]);

  const interviewsByUser = groupByUser(interviews.filter((i) => i.application)); // skip orphans
  const followUpsByUser = groupByUser(followUps);
  const userIds = new Set([...interviewsByUser.keys(), ...followUpsByUser.keys()]);

  const result = { emails: 0, interviews: 0, followUps: 0, failed: 0 };
  if (userIds.size === 0) return result;

  const users = await User.find({ _id: { $in: [...userIds] } });

  for (const user of users) {
    const prefs = user.settings?.reminders;
    if (!prefs?.enabled) continue;

    const dueInterviews = prefs.interviews
      ? (interviewsByUser.get(String(user._id)) ?? []).filter((i) => withinLead(i, prefs.interviewLeadHours, now))
      : [];
    const dueFollowUps = prefs.followUps ? followUpsByUser.get(String(user._id)) ?? [] : [];

    const digest = buildDigest({
      name: user.name,
      interviews: dueInterviews.map((i) => i.toJSON()),
      followUps: dueFollowUps.map((a) => a.toJSON()),
      clientUrl: env.CLIENT_URL,
      timeZone: env.REMINDER_TIMEZONE,
    });
    if (!digest) continue;

    try {
      await sendMail({ to: user.email, ...digest });
    } catch (err) {
      result.failed += 1;
      console.error(`Reminder email to user ${user.id} failed: ${err.message}`);
      continue; // nothing is marked as sent, so the next run tries again
    }

    // Marking sent is not "activity", so leave updatedAt alone.
    if (dueInterviews.length) {
      await Interview.updateMany({ _id: { $in: dueInterviews.map((i) => i._id) } }, { $set: { reminderSentAt: now } }, { timestamps: false });
    }
    if (dueFollowUps.length) {
      await Application.updateMany({ _id: { $in: dueFollowUps.map((a) => a._id) } }, { $set: { followUpReminderSentAt: now } }, { timestamps: false });
    }
    result.emails += 1;
    result.interviews += dueInterviews.length;
    result.followUps += dueFollowUps.length;
  }

  return result;
}
