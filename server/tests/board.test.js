import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import { Interview } from '../src/models/Interview.js';
import { ORDER_STEP, assignOrders, computeOrder, insertIntoOrder, needsRebalance } from '../src/services/boardOrder.js';
import { boardQuerySchema, moveApplicationSchema } from '../src/validators/application.validators.js';
import {
  createInterviewSchema,
  listInterviewsQuerySchema,
  updateInterviewSchema,
} from '../src/validators/interview.validators.js';

const id = () => String(new mongoose.Types.ObjectId());

describe('computeOrder', () => {
  it('uses the step for an empty column', () => assert.equal(computeOrder(null, null), ORDER_STEP));
  it('goes above the first card', () => assert.equal(computeOrder(null, 1024), 0));
  it('goes below the last card', () => assert.equal(computeOrder(2048, null), 3072));
  it('lands between two cards', () => assert.equal(computeOrder(1024, 2048), 1536));

  it('keeps a strict order after many drops into the same gap', () => {
    let low = 1024;
    const high = 2048;
    for (let i = 0; i < 30; i++) {
      const mid = computeOrder(low, high);
      assert.ok(mid > low && mid < high);
      low = mid;
    }
  });
});

describe('needsRebalance', () => {
  it('is false at the ends of a column', () => {
    assert.equal(needsRebalance(null, 5), false);
    assert.equal(needsRebalance(5, null), false);
  });
  it('is false when there is room', () => assert.equal(needsRebalance(1024, 2048), false));
  it('is true when the gap is tiny, equal, or reversed', () => {
    assert.equal(needsRebalance(1, 1 + 1e-9), true);
    assert.equal(needsRebalance(5, 5), true);
    assert.equal(needsRebalance(9, 3), true);
  });
});

describe('insertIntoOrder and assignOrders', () => {
  const ids = ['a', 'b', 'c'];
  it('inserts after prev', () => assert.deepEqual(insertIntoOrder(ids, 'x', 'a', 'b'), ['a', 'x', 'b', 'c']));
  it('inserts before next when there is no prev', () => assert.deepEqual(insertIntoOrder(ids, 'x', null, 'a'), ['x', 'a', 'b', 'c']));
  it('inserts at the end after the last card', () => assert.deepEqual(insertIntoOrder(ids, 'x', 'c', null), ['a', 'b', 'c', 'x']));
  it('goes to the top when no neighbour is found', () => assert.deepEqual(insertIntoOrder(ids, 'x', null, null), ['x', 'a', 'b', 'c']));
  it('never duplicates the moved card', () => assert.deepEqual(insertIntoOrder(['a', 'x', 'b'], 'x', 'b', null), ['a', 'b', 'x']));

  it('assigns evenly spaced orders', () => {
    assert.deepEqual(assignOrders(['a', 'b']), [
      { id: 'a', order: 1024 },
      { id: 'b', order: 2048 },
    ]);
  });
});

describe('move and board validators', () => {
  it('accepts a move with neighbours', () => {
    assert.equal(moveApplicationSchema.safeParse({ status: 'Interview', prevId: id(), nextId: null }).success, true);
  });
  it('accepts a move into an empty column', () => {
    assert.equal(moveApplicationSchema.safeParse({ status: 'Offer' }).success, true);
  });
  it('rejects an unknown stage or a malformed id', () => {
    assert.equal(moveApplicationSchema.safeParse({ status: 'Ghosted' }).success, false);
    assert.equal(moveApplicationSchema.safeParse({ status: 'Offer', prevId: 'not-an-id' }).success, false);
  });
  it('validates board filters', () => {
    assert.equal(boardQuerySchema.safeParse({ jobType: 'Internship', q: 'goo' }).success, true);
    assert.equal(boardQuerySchema.safeParse({ jobType: 'Nope' }).success, false);
  });
});

describe('interview validators', () => {
  const base = { application: id(), round: ' Technical 1 ', scheduledAt: '2026-12-20T09:30:00.000Z' };

  it('accepts a minimal interview and fills defaults', () => {
    const r = createInterviewSchema.parse(base);
    assert.equal(r.round, 'Technical 1');
    assert.equal(r.type, 'Technical');
    assert.equal(r.status, 'Scheduled');
    assert.equal(r.outcome, 'Pending');
    assert.ok(r.scheduledAt instanceof Date);
  });

  it('requires a valid application, round and date', () => {
    assert.equal(createInterviewSchema.safeParse({ ...base, application: 'x' }).success, false);
    assert.equal(createInterviewSchema.safeParse({ ...base, round: '' }).success, false);
    assert.equal(createInterviewSchema.safeParse({ ...base, scheduledAt: 'tomorrow-ish' }).success, false);
    assert.equal(createInterviewSchema.safeParse({ application: base.application, round: 'R1' }).success, false);
  });

  it('rejects unsafe meeting links', () => {
    assert.equal(createInterviewSchema.safeParse({ ...base, meetingLink: 'javascript:alert(1)' }).success, false);
    assert.equal(createInterviewSchema.safeParse({ ...base, meetingLink: 'https://meet.google.com/abc' }).success, true);
  });

  it('supports partial updates and clearing notes', () => {
    assert.deepEqual(updateInterviewSchema.parse({ outcome: 'Passed' }), { outcome: 'Passed' });
    assert.equal(updateInterviewSchema.parse({ prepNotes: '' }).prepNotes, null);
    assert.equal(updateInterviewSchema.safeParse({}).success, false);
  });

  it('defaults the list to upcoming and caps the page size', () => {
    assert.equal(listInterviewsQuerySchema.parse({}).when, 'upcoming');
    assert.equal(listInterviewsQuerySchema.safeParse({ limit: '500' }).success, false);
    assert.equal(listInterviewsQuerySchema.safeParse({ when: 'someday' }).success, false);
  });
});

describe('Interview model', () => {
  it('requires user, application, round and date', () => {
    const err = new Interview({}).validateSync();
    assert.ok(err.errors.user && err.errors.application && err.errors.round && err.errors.scheduledAt);
  });
  it('hides the owner and exposes id in JSON', () => {
    const json = new Interview({
      user: new mongoose.Types.ObjectId(),
      application: new mongoose.Types.ObjectId(),
      round: 'R1',
      scheduledAt: new Date(),
    }).toJSON();
    assert.ok(json.id);
    assert.equal('user' in json, false);
    assert.equal(json.status, 'Scheduled');
  });
});
