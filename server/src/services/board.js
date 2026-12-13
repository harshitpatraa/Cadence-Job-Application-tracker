import { Application } from '../models/Application.js';
import { ORDER_STEP } from './boardOrder.js';

/** Order value that puts a card at the top of a column. */
export async function topOrder(userId, status) {
  const first = await Application.findOne({ user: userId, status, order: { $ne: null } })
    .sort({ order: 1 })
    .select('order')
    .lean();
  return first ? first.order - ORDER_STEP : ORDER_STEP;
}

/**
 * Applications created before the board existed have no order. Give them one (newest first, below any
 * already-ordered cards) so the board always has a stable arrangement.
 */
export async function ensureOrders(userId) {
  const unordered = await Application.find({ user: userId, $or: [{ order: { $exists: false } }, { order: null }] })
    .sort({ updatedAt: -1 })
    .select('status')
    .lean();
  if (unordered.length === 0) return;

  // Highest existing order per column, so legacy cards are appended below the ones already placed.
  const ordered = await Application.find({ user: userId, order: { $ne: null } })
    .sort({ order: -1 })
    .select('status order')
    .lean();
  const next = {};
  for (const doc of ordered) if (!(doc.status in next)) next[doc.status] = doc.order;

  const writes = unordered.map((doc) => {
    next[doc.status] = (next[doc.status] ?? 0) + ORDER_STEP;
    return { updateOne: { filter: { _id: doc._id }, update: { $set: { order: next[doc.status] } } } };
  });
  await Application.bulkWrite(writes, { timestamps: false }); // reordering is not "activity"
}
