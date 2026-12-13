// Turns a user's applications into the numbers behind the Analytics page.
// Kept free of database code so every calculation can be unit tested.

export const FUNNEL = ['Applied', 'Assessment', 'Interview', 'Final Round', 'Offer'];
export const RANGES = { '30d': 30, '90d': 90, '12m': 365, all: null };
export const WEEKS_SHOWN = 12;
export const AWAITING_DAYS = 14;

const DAY = 24 * 60 * 60 * 1000;
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : null);

/** Which stages an application has been in, from its recorded history plus where it is now. */
function describe(app) {
  const reached = new Set([app.status, ...(app.statusHistory || []).map((e) => e.status)]);
  let furthest = -1;
  FUNNEL.forEach((stage, i) => {
    if (reached.has(stage)) furthest = i;
  });
  const rejected = reached.has('Rejected');
  if (rejected) furthest = Math.max(furthest, 0); // you can only be rejected after applying
  return { furthest, rejected, date: new Date(app.appliedDate ?? app.createdAt) };
}

export const furthestIndex = (app) => describe(app).furthest;

/** Monday 00:00 UTC of the week containing `date`. */
export function weekStart(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

const isoDay = (d) => d.toISOString().slice(0, 10);

export function buildAnalytics(applications, { now = new Date(), range = '90d' } = {}) {
  const days = RANGES[range];
  const since = days == null ? null : new Date(now.getTime() - days * DAY);

  // Apps that were only ever on the wishlist have not been sent yet, so they are not counted.
  const sent = applications.map((app) => ({ app, ...describe(app) })).filter((a) => a.furthest >= 0);
  const inRange = since ? sent.filter((a) => a.date >= since) : sent;

  const applied = inRange.length;
  const count = (list, test) => list.filter(test).length;

  const funnel = FUNNEL.map((stage, i) => ({ stage, count: count(inRange, (a) => a.furthest >= i) }));
  funnel.forEach((row, i) => {
    row.fromApplied = percent(row.count, applied);
    row.fromPrevious = i === 0 ? null : percent(row.count, funnel[i - 1].count);
  });

  const responded = count(inRange, (a) => a.furthest >= 1 || a.rejected); // a rejection is still a reply
  const rates = {
    response: percent(responded, applied),
    interview: percent(count(inRange, (a) => a.furthest >= 2), applied),
    offer: percent(count(inRange, (a) => a.furthest >= 4), applied),
    rejection: percent(count(inRange, (a) => a.rejected), applied),
  };
  const counts = {
    responded,
    interviews: count(inRange, (a) => a.furthest >= 2),
    offers: count(inRange, (a) => a.furthest >= 4),
    rejected: count(inRange, (a) => a.rejected),
  };

  // Applications per week for the last 12 weeks, independent of the selected range.
  const thisWeek = weekStart(now);
  const buckets = new Map();
  for (let i = WEEKS_SHOWN - 1; i >= 0; i--) {
    const start = new Date(thisWeek.getTime() - i * 7 * DAY);
    buckets.set(isoDay(start), 0);
  }
  for (const a of sent) {
    const key = isoDay(weekStart(a.date));
    if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
  }
  const weekly = [...buckets].map(([weekStartDate, n]) => ({ weekStart: weekStartDate, count: n }));

  const group = (keyOf) => {
    const map = new Map();
    for (const a of inRange) {
      const key = keyOf(a.app) || 'Unknown';
      const row = map.get(key) ?? { applied: 0, interviews: 0, offers: 0 };
      row.applied += 1;
      if (a.furthest >= 2) row.interviews += 1;
      if (a.furthest >= 4) row.offers += 1;
      map.set(key, row);
    }
    return [...map].map(([name, row]) => ({ name, ...row })).sort((x, y) => y.applied - x.applied || x.name.localeCompare(y.name));
  };

  const cutoff = new Date(now.getTime() - AWAITING_DAYS * DAY);
  const awaitingReply = count(
    sent,
    (a) => ['Applied', 'Assessment'].includes(a.app.status) && a.date <= cutoff && new Date(a.app.updatedAt) <= cutoff
  );

  return {
    range,
    applied,
    rates,
    counts,
    funnel,
    weekly,
    sources: group((app) => app.source).slice(0, 6),
    jobTypes: group((app) => app.jobType),
    awaitingReply,
    awaitingDays: AWAITING_DAYS,
  };
}
