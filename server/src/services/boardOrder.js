// Fractional ordering: each card stores a number, and moving a card only rewrites that one number.
// Dropping between two cards gives it the midpoint of their numbers. If a column gets too crowded
// (the gap becomes tiny) the whole column is renumbered with even spacing.

export const ORDER_STEP = 1024;
export const MIN_GAP = 1e-6;

/** The order value for a card placed between `prev` and `next` (either may be null for the ends). */
export function computeOrder(prev, next) {
  if (prev == null && next == null) return ORDER_STEP;
  if (prev == null) return next - ORDER_STEP;
  if (next == null) return prev + ORDER_STEP;
  return (prev + next) / 2;
}

/** True when there is no usable gap between the neighbours (too small, equal, or out of order). */
export function needsRebalance(prev, next) {
  if (prev == null || next == null) return false;
  return !(next - prev >= MIN_GAP);
}

/**
 * Returns the column's ids with `movedId` inserted right after `prevId`, or right before `nextId`,
 * or at the top if neither is in the column.
 */
export function insertIntoOrder(ids, movedId, prevId, nextId) {
  const list = ids.filter((id) => id !== movedId);
  let index = 0;
  if (prevId && list.includes(prevId)) index = list.indexOf(prevId) + 1;
  else if (nextId && list.includes(nextId)) index = list.indexOf(nextId);
  list.splice(index, 0, movedId);
  return list;
}

/** Evenly spaced order values for a list of ids. */
export const assignOrders = (ids) => ids.map((id, i) => ({ id, order: (i + 1) * ORDER_STEP }));
