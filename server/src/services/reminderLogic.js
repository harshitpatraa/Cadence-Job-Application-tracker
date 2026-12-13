// Pure helpers for reminders (no database, no environment) so they can be unit tested.

const HOUR = 60 * 60 * 1000;

/** The hour (0-23) it currently is in the given timezone. */
export function hourInTimezone(date, timeZone) {
  return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(date));
}

/** True when an interview starts in the future but within `leadHours` from now. */
export function withinLead(interview, leadHours, now) {
  const start = new Date(interview.scheduledAt).getTime();
  return start > now.getTime() && start <= now.getTime() + leadHours * HOUR;
}

/** A follow-up needs an email when none was sent yet, or the last one was sent before the current due date. */
export function needsFollowUpReminder(application) {
  if (!application.followUpReminderSentAt) return true;
  return new Date(application.followUpReminderSentAt) < new Date(application.followUpDate);
}

/** Groups items by the id of the user they belong to. */
export function groupByUser(items) {
  const map = new Map();
  for (const item of items) {
    const key = String(item.user);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

// Anything that came from user input is escaped before it goes into HTML.
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);

const when = (date, timeZone) =>
  new Date(date).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone });

const day = (date) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Builds one email covering everything due for a person. Returns null when there is nothing to say.
 * `interviews` need { round, scheduledAt, meetingLink, application: { company, role } }.
 * `followUps` need { company, role, status, followUpDate }.
 */
export function buildDigest({ name, interviews = [], followUps = [], clientUrl, timeZone }) {
  const total = interviews.length + followUps.length;
  if (total === 0) return null;

  const first = interviews[0]?.application?.company ?? followUps[0]?.company;
  const subject =
    total === 1
      ? interviews.length
        ? `Interview reminder: ${first}`
        : `Time to follow up with ${first}`
      : `Cadence: ${total} reminders for you`;

  const greeting = name ? `Hi ${name.split(' ')[0]},` : 'Hi,';
  const textLines = [greeting, ''];
  const htmlParts = [`<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>`];

  if (interviews.length) {
    textLines.push('Upcoming interviews', ...interviews.flatMap((i) => [
      `- ${i.application?.company ?? 'Interview'}: ${i.round}, ${when(i.scheduledAt, timeZone)}`,
      ...(i.meetingLink ? [`  Join: ${i.meetingLink}`] : []),
    ]), '');
    htmlParts.push('<h2 style="margin:16px 0 8px;font-size:16px">Upcoming interviews</h2><ul style="padding-left:18px;margin:0">');
    for (const i of interviews) {
      const link = i.meetingLink ? ` &middot; <a href="${escapeHtml(i.meetingLink)}">Join</a>` : '';
      htmlParts.push(
        `<li style="margin-bottom:8px"><strong>${escapeHtml(i.application?.company ?? 'Interview')}</strong> &ndash; ${escapeHtml(i.round)}<br>` +
          `<span style="color:#555">${escapeHtml(when(i.scheduledAt, timeZone))}</span>${link}</li>`
      );
    }
    htmlParts.push('</ul>');
  }

  if (followUps.length) {
    textLines.push('Follow-ups due', ...followUps.map((f) => `- ${f.company}: ${f.role} (${f.status}), due ${day(f.followUpDate)}`), '');
    htmlParts.push('<h2 style="margin:16px 0 8px;font-size:16px">Follow-ups due</h2><ul style="padding-left:18px;margin:0">');
    for (const f of followUps) {
      htmlParts.push(
        `<li style="margin-bottom:8px"><strong>${escapeHtml(f.company)}</strong> &ndash; ${escapeHtml(f.role)}<br>` +
          `<span style="color:#555">${escapeHtml(f.status)} &middot; due ${escapeHtml(day(f.followUpDate))}</span></li>`
      );
    }
    htmlParts.push('</ul>');
  }

  const base = (clientUrl || '').replace(/\/$/, '');
  const target = interviews.length ? `${base}/interviews` : `${base}/applications`;
  textLines.push(`Open Cadence: ${target}`, '', 'You can change these emails in Settings.');
  htmlParts.push(
    `<p style="margin:24px 0 0"><a href="${escapeHtml(target)}" style="background:#4F46E5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open Cadence</a></p>`,
    '<p style="margin:24px 0 0;color:#777;font-size:12px">You can change these emails in Settings.</p>'
  );

  const html = `<div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;max-width:520px">${htmlParts.join('')}</div>`;
  return { subject, text: textLines.join('\n'), html };
}
