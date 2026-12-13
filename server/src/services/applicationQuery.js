import { IN_PROGRESS_STATUSES, INTERVIEW_STATUSES, STATUSES } from '../constants/application.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Builds the MongoDB filter for the list endpoint. Always scoped to one user. */
export function buildFilter(userId, { q, status, jobType } = {}) {
  const filter = { user: userId };
  if (status) filter.status = status;
  if (jobType) filter.jobType = jobType;
  if (q) {
    // Escaped so user input is matched literally and cannot inject regex patterns.
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ company: pattern }, { role: pattern }, { location: pattern }];
  }
  return filter;
}

/** `_id` is the tie-breaker so pages never repeat or skip rows when many rows share a sort value. */
export function buildSort(sortBy, sortDir) {
  return { [sortBy]: sortDir === 'asc' ? 1 : -1, _id: -1 };
}

export function paginationMeta(page, limit, total) {
  const totalPages = Math.max(Math.ceil(total / limit), 1);
  return { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
}

/** Turns grouped counts into the numbers the dashboard needs. */
export function summarizeCounts(groups, appliedThisWeek) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const { _id, count } of groups) if (_id in byStatus) byStatus[_id] = count;

  const sum = (list) => list.reduce((n, s) => n + byStatus[s], 0);
  return {
    total: sum(STATUSES),
    byStatus,
    inProgress: sum(IN_PROGRESS_STATUSES),
    interviews: sum(INTERVIEW_STATUSES),
    offers: byStatus.Offer,
    appliedThisWeek,
  };
}
