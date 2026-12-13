import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Application } from '../src/models/Application.js';
import { buildFilter, buildSort, paginationMeta, summarizeCounts } from '../src/services/applicationQuery.js';
import {
  createApplicationSchema,
  listQuerySchema,
  updateApplicationSchema,
} from '../src/validators/application.validators.js';

describe('createApplicationSchema', () => {
  it('accepts a minimal application and fills defaults', () => {
    const r = createApplicationSchema.parse({ company: ' Google ', role: 'SDE Intern' });
    assert.equal(r.company, 'Google');
    assert.equal(r.status, 'Applied');
    assert.equal(r.jobType, 'Internship');
    assert.equal(r.workMode, 'On-site');
  });

  it('rejects a missing company', () => {
    const r = createApplicationSchema.safeParse({ company: '  ', role: 'SDE' });
    assert.equal(r.success, false);
    assert.equal(r.error.issues[0].path[0], 'company');
  });

  it('turns blank optional fields into null', () => {
    const r = createApplicationSchema.parse({ company: 'A', role: 'B', link: '', location: '', appliedDate: '' });
    assert.equal(r.link, null);
    assert.equal(r.location, null);
    assert.equal(r.appliedDate, null);
  });

  it('parses date strings into dates', () => {
    const r = createApplicationSchema.parse({ company: 'A', role: 'B', appliedDate: '2026-12-01' });
    assert.ok(r.appliedDate instanceof Date);
    assert.equal(r.appliedDate.toISOString().slice(0, 10), '2026-12-01');
  });

  it('rejects unsafe or malformed links', () => {
    for (const link of ['javascript:alert(1)', 'not a url', 'ftp://example.com/file']) {
      assert.equal(createApplicationSchema.safeParse({ company: 'A', role: 'B', link }).success, false, link);
    }
    assert.equal(createApplicationSchema.safeParse({ company: 'A', role: 'B', link: 'https://jobs.example.com/1' }).success, true);
  });

  it('rejects unknown statuses', () => {
    assert.equal(createApplicationSchema.safeParse({ company: 'A', role: 'B', status: 'Ghosted' }).success, false);
  });

  it('drops unknown fields such as user', () => {
    const r = createApplicationSchema.parse({ company: 'A', role: 'B', user: 'someone-else' });
    assert.equal('user' in r, false);
  });
});

describe('updateApplicationSchema', () => {
  it('requires at least one field', () => {
    assert.equal(updateApplicationSchema.safeParse({}).success, false);
  });

  it('allows partial updates without applying defaults', () => {
    const r = updateApplicationSchema.parse({ status: 'Interview' });
    assert.deepEqual(r, { status: 'Interview' });
  });

  it('allows clearing a field with an empty string', () => {
    assert.equal(updateApplicationSchema.parse({ notes: '' }).notes, null);
  });
});

describe('listQuerySchema', () => {
  it('applies defaults', () => {
    const r = listQuerySchema.parse({});
    assert.deepEqual(r, { page: 1, limit: 10, sortBy: 'updatedAt', sortDir: 'desc' });
  });

  it('coerces numbers from query strings and caps the page size', () => {
    assert.equal(listQuerySchema.parse({ page: '3', limit: '20' }).page, 3);
    assert.equal(listQuerySchema.safeParse({ limit: '500' }).success, false);
    assert.equal(listQuerySchema.safeParse({ page: '0' }).success, false);
  });

  it('only allows whitelisted sort fields', () => {
    assert.equal(listQuerySchema.safeParse({ sortBy: 'passwordHash' }).success, false);
  });
});

describe('query helpers', () => {
  const userId = new mongoose.Types.ObjectId();

  it('always scopes the filter to the user', () => {
    assert.equal(buildFilter(userId, {}).user, userId);
  });

  it('escapes regex characters in search text', () => {
    const { $or } = buildFilter(userId, { q: 'c++ (dev)' });
    assert.ok($or[0].company.test('Looking for C++ (Dev) roles'));
    assert.equal($or[0].company.test('c dev'), false);
  });

  it('adds status and job type filters', () => {
    const f = buildFilter(userId, { status: 'Offer', jobType: 'Internship' });
    assert.equal(f.status, 'Offer');
    assert.equal(f.jobType, 'Internship');
  });

  it('sorts with a stable tie-breaker', () => {
    assert.deepEqual(buildSort('company', 'asc'), { company: 1, _id: -1 });
  });

  it('computes pagination metadata', () => {
    assert.deepEqual(paginationMeta(2, 10, 25), { page: 2, limit: 10, total: 25, totalPages: 3, hasNext: true, hasPrev: true });
    assert.equal(paginationMeta(1, 10, 0).totalPages, 1);
  });

  it('summarizes status counts for the dashboard', () => {
    const s = summarizeCounts(
      [{ _id: 'Applied', count: 4 }, { _id: 'Interview', count: 2 }, { _id: 'Offer', count: 1 }, { _id: 'Rejected', count: 3 }],
      5
    );
    assert.equal(s.total, 10);
    assert.equal(s.inProgress, 6);
    assert.equal(s.interviews, 2);
    assert.equal(s.offers, 1);
    assert.equal(s.appliedThisWeek, 5);
    assert.equal(s.byStatus.Wishlist, 0);
  });
});

describe('Application model', () => {
  it('requires user, company and role', () => {
    const err = new Application({}).validateSync();
    assert.ok(err.errors.user && err.errors.company && err.errors.role);
  });

  it('rejects an invalid status', () => {
    const err = new Application({ user: new mongoose.Types.ObjectId(), company: 'A', role: 'B', status: 'Nope' }).validateSync();
    assert.ok(err.errors.status);
  });

  it('hides the owner and exposes id in JSON', () => {
    const json = new Application({ user: new mongoose.Types.ObjectId(), company: 'A', role: 'B' }).toJSON();
    assert.ok(json.id);
    assert.equal('user' in json, false);
    assert.equal(json.status, 'Applied');
  });
});
