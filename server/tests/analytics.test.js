import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildAnalytics, furthestIndex, weekStart } from '../src/services/analytics.js';

const NOW = new Date('2026-12-10T12:00:00Z'); // a Thursday
const daysAgo = (n) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

const app = (status, history, extra = {}) => ({
  status,
  statusHistory: history.map((s) => ({ status: s })),
  appliedDate: daysAgo(5),
  createdAt: daysAgo(5),
  updatedAt: daysAgo(1),
  source: 'LinkedIn',
  jobType: 'Internship',
  ...extra,
});

describe('furthestIndex', () => {
  it('is -1 for something still on the wishlist', () => assert.equal(furthestIndex(app('Wishlist', ['Wishlist'])), -1));
  it('follows the deepest stage ever reached, even after a rejection', () => {
    assert.equal(furthestIndex(app('Rejected', ['Applied', 'Interview', 'Rejected'])), 2);
  });
  it('counts a rejection with no earlier stage as having applied', () => {
    assert.equal(furthestIndex(app('Rejected', ['Rejected'])), 0);
  });
  it('works for a card created directly at a later stage', () => {
    assert.equal(furthestIndex(app('Offer', ['Offer'])), 4);
  });
});

describe('buildAnalytics', () => {
  const apps = [
    app('Applied', ['Applied']),
    app('Applied', ['Applied']),
    app('Assessment', ['Applied', 'Assessment']),
    app('Interview', ['Applied', 'Interview']),
    app('Rejected', ['Applied', 'Interview', 'Rejected']),
    app('Offer', ['Applied', 'Assessment', 'Interview', 'Final Round', 'Offer']),
    app('Rejected', ['Applied', 'Rejected']),
    app('Wishlist', ['Wishlist']),
  ];
  const result = buildAnalytics(apps, { now: NOW, range: '90d' });

  it('ignores wishlist-only items', () => assert.equal(result.applied, 7));

  it('builds the funnel from the furthest stage reached', () => {
    assert.deepEqual(result.funnel.map((f) => f.count), [7, 4, 3, 1, 1]);
    assert.equal(result.funnel[0].fromApplied, 100);
    assert.equal(result.funnel[2].fromPrevious, 75); // 3 of 4
    assert.equal(result.funnel[2].fromApplied, 43); // 3 of 7
  });

  it('calculates rates, counting a rejection as a response', () => {
    assert.equal(result.counts.responded, 5); // assessment, interview, rejected x2, offer
    assert.equal(result.rates.response, 71);
    assert.equal(result.rates.interview, 43);
    assert.equal(result.rates.offer, 14);
    assert.equal(result.rates.rejection, 29);
  });

  it('returns null rates when nothing was applied to', () => {
    const empty = buildAnalytics([], { now: NOW });
    assert.equal(empty.applied, 0);
    assert.equal(empty.rates.response, null);
    assert.equal(empty.funnel[0].fromApplied, null);
  });

  it('groups by source and treats a missing source as Unknown', () => {
    const r = buildAnalytics(
      [app('Applied', ['Applied'], { source: 'Referral' }), app('Interview', ['Applied', 'Interview'], { source: null }), app('Applied', ['Applied'], { source: 'Referral' })],
      { now: NOW }
    );
    assert.deepEqual(r.sources.map((s) => [s.name, s.applied, s.interviews]), [['Referral', 2, 0], ['Unknown', 1, 1]]);
  });

  it('limits the totals to the selected range', () => {
    const old = app('Applied', ['Applied'], { appliedDate: daysAgo(100), createdAt: daysAgo(100) });
    const list = [app('Applied', ['Applied']), old];
    assert.equal(buildAnalytics(list, { now: NOW, range: '30d' }).applied, 1);
    assert.equal(buildAnalytics(list, { now: NOW, range: '12m' }).applied, 2);
    assert.equal(buildAnalytics(list, { now: NOW, range: 'all' }).applied, 2);
  });

  it('falls back to the created date when there is no applied date', () => {
    const r = buildAnalytics([app('Applied', ['Applied'], { appliedDate: null })], { now: NOW, range: '30d' });
    assert.equal(r.applied, 1);
  });

  it('flags applications waiting two weeks or more with no update', () => {
    const waiting = app('Applied', ['Applied'], { appliedDate: daysAgo(20), createdAt: daysAgo(20), updatedAt: daysAgo(20) });
    const touched = app('Applied', ['Applied'], { appliedDate: daysAgo(20), createdAt: daysAgo(20), updatedAt: daysAgo(2) });
    const moved = app('Interview', ['Applied', 'Interview'], { appliedDate: daysAgo(20), createdAt: daysAgo(20), updatedAt: daysAgo(20) });
    assert.equal(buildAnalytics([waiting, touched, moved], { now: NOW }).awaitingReply, 1);
  });
});

describe('weekly buckets', () => {
  it('starts weeks on Monday (UTC)', () => {
    assert.equal(weekStart(new Date('2026-12-10T12:00:00Z')).toISOString().slice(0, 10), '2026-12-07');
    assert.equal(weekStart(new Date('2026-12-13T23:59:00Z')).toISOString().slice(0, 10), '2026-12-07'); // Sunday
    assert.equal(weekStart(new Date('2026-12-14T00:00:00Z')).toISOString().slice(0, 10), '2026-12-14');
  });

  it('returns the last 12 weeks, oldest first, filling gaps with zero', () => {
    const r = buildAnalytics([app('Applied', ['Applied'], { appliedDate: '2026-12-08T00:00:00Z' }), app('Applied', ['Applied'], { appliedDate: '2026-12-01T00:00:00Z' })], { now: NOW });
    assert.equal(r.weekly.length, 12);
    assert.equal(r.weekly.at(-1).weekStart, '2026-12-07');
    assert.equal(r.weekly.at(-1).count, 1);
    assert.equal(r.weekly.at(-2).count, 1);
    assert.equal(r.weekly[0].count, 0);
  });

  it('ignores applications older than twelve weeks', () => {
    const r = buildAnalytics([app('Applied', ['Applied'], { appliedDate: daysAgo(200), createdAt: daysAgo(200) })], { now: NOW, range: 'all' });
    assert.equal(r.weekly.reduce((n, w) => n + w.count, 0), 0);
  });
});
