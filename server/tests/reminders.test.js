import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildDigest, escapeHtml, groupByUser, hourInTimezone, needsFollowUpReminder, withinLead } from '../src/services/reminderLogic.js';
import { updateSettingsSchema } from '../src/validators/settings.validators.js';

const NOW = new Date('2026-12-10T03:00:00Z'); // 08:30 in India

describe('hourInTimezone', () => {
  it('converts to the target timezone', () => {
    assert.equal(hourInTimezone(NOW, 'Asia/Kolkata'), 8);
    assert.equal(hourInTimezone(NOW, 'UTC'), 3);
  });
  it('uses a 24 hour clock at midnight', () => {
    assert.equal(hourInTimezone(new Date('2026-12-10T00:10:00Z'), 'UTC'), 0);
  });
});

describe('withinLead', () => {
  const at = (hours) => ({ scheduledAt: new Date(NOW.getTime() + hours * 3_600_000) });
  it('is true inside the lead window', () => assert.equal(withinLead(at(10), 24, NOW), true));
  it('is true exactly at the edge', () => assert.equal(withinLead(at(24), 24, NOW), true));
  it('is false beyond the window', () => assert.equal(withinLead(at(25), 24, NOW), false));
  it('is false once the interview has started', () => assert.equal(withinLead(at(-1), 24, NOW), false));
});

describe('needsFollowUpReminder', () => {
  const due = '2026-12-09T00:00:00Z';
  it('is true when no reminder was sent', () => assert.equal(needsFollowUpReminder({ followUpDate: due, followUpReminderSentAt: null }), true));
  it('is false once a reminder went out for this date', () => {
    assert.equal(needsFollowUpReminder({ followUpDate: due, followUpReminderSentAt: '2026-12-09T08:00:00Z' }), false);
  });
  it('is true again when the due date moved past the last reminder', () => {
    assert.equal(needsFollowUpReminder({ followUpDate: '2026-12-12T00:00:00Z', followUpReminderSentAt: '2026-12-09T08:00:00Z' }), true);
  });
});

describe('groupByUser', () => {
  it('groups items by owner', () => {
    const g = groupByUser([{ user: 'a', n: 1 }, { user: 'b', n: 2 }, { user: 'a', n: 3 }]);
    assert.deepEqual(g.get('a').map((x) => x.n), [1, 3]);
    assert.equal(g.get('b').length, 1);
  });
});

describe('buildDigest', () => {
  const interview = { round: 'Technical 1', scheduledAt: '2026-12-10T08:30:00Z', meetingLink: 'https://meet.example.com/x', application: { company: 'Acme', role: 'SDE' } };
  const followUp = { company: 'Globex', role: 'Backend', status: 'Applied', followUpDate: '2026-12-09T00:00:00Z' };
  const base = { name: 'Harshit Patra', clientUrl: 'http://localhost:5173/', timeZone: 'Asia/Kolkata' };

  it('returns null when there is nothing due', () => assert.equal(buildDigest({ ...base }), null));

  it('names the company in a single-item subject', () => {
    assert.equal(buildDigest({ ...base, interviews: [interview] }).subject, 'Interview reminder: Acme');
    assert.equal(buildDigest({ ...base, followUps: [followUp] }).subject, 'Time to follow up with Globex');
  });

  it('counts items in a combined subject and includes both sections', () => {
    const d = buildDigest({ ...base, interviews: [interview], followUps: [followUp] });
    assert.equal(d.subject, 'Cadence: 2 reminders for you');
    assert.match(d.text, /Upcoming interviews/);
    assert.match(d.text, /Follow-ups due/);
    assert.match(d.text, /Hi Harshit,/);
    assert.match(d.html, /Join/);
  });

  it('links to the right page without a double slash', () => {
    assert.match(buildDigest({ ...base, interviews: [interview] }).text, /http:\/\/localhost:5173\/interviews/);
    assert.match(buildDigest({ ...base, followUps: [followUp] }).text, /http:\/\/localhost:5173\/applications/);
  });

  it('escapes anything a person typed before putting it in HTML', () => {
    const evil = { ...followUp, company: '<script>alert(1)</script>', role: 'Dev & "Ops"' };
    const { html } = buildDigest({ ...base, followUps: [evil] });
    assert.equal(html.includes('<script>'), false);
    assert.match(html, /&lt;script&gt;/);
    assert.match(html, /Dev &amp; &quot;Ops&quot;/);
  });

  it('escapeHtml handles empty values', () => {
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(`a'b`), 'a&#39;b');
  });
});

describe('updateSettingsSchema', () => {
  it('accepts partial reminder updates', () => {
    assert.deepEqual(updateSettingsSchema.parse({ reminders: { enabled: false } }), { reminders: { enabled: false } });
    assert.equal(updateSettingsSchema.safeParse({ reminders: { interviewLeadHours: 48 } }).success, true);
  });
  it('rejects empty or out-of-range values', () => {
    assert.equal(updateSettingsSchema.safeParse({ reminders: {} }).success, false);
    assert.equal(updateSettingsSchema.safeParse({ reminders: { interviewLeadHours: 0 } }).success, false);
    assert.equal(updateSettingsSchema.safeParse({ reminders: { interviewLeadHours: 100 } }).success, false);
    assert.equal(updateSettingsSchema.safeParse({ reminders: { enabled: 'yes' } }).success, false);
  });
});
