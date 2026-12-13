import mongoose from 'mongoose';
import { STATUSES } from '../constants/application.js';
import { Application } from '../models/Application.js';
import { Interview } from '../models/Interview.js';
import { ResumeCheck } from '../models/ResumeCheck.js';
import { buildFilter, buildSort, paginationMeta, summarizeCounts } from '../services/applicationQuery.js';
import { ensureOrders, topOrder } from '../services/board.js';
import { assignOrders, computeOrder, insertIntoOrder, needsRebalance } from '../services/boardOrder.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/** Finds one application that belongs to the signed-in user, or throws 404 (never reveals other users' data). */
async function findOwned(id, userId) {
  const notFound = () => ApiError.notFound('Application not found', { code: 'APPLICATION_NOT_FOUND' });
  if (!mongoose.isValidObjectId(id)) throw notFound();
  const application = await Application.findOne({ _id: id, user: userId });
  if (!application) throw notFound();
  return application;
}

export const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, sortBy, sortDir } = req.query; // already validated and coerced
  const filter = buildFilter(req.user._id, req.query);

  const [items, total] = await Promise.all([
    Application.find(filter)
      .sort(buildSort(sortBy, sortDir))
      .collation({ locale: 'en', strength: 2 }) // case-insensitive sorting for company and role
      .skip((page - 1) * limit)
      .limit(limit),
    Application.countDocuments(filter),
  ]);

  res.json({ success: true, data: { items, pagination: paginationMeta(page, limit, total) } });
});

export const getApplication = asyncHandler(async (req, res) => {
  const application = await findOwned(req.params.id, req.user._id);
  res.json({ success: true, data: { application } });
});

export const createApplication = asyncHandler(async (req, res) => {
  const application = await Application.create({
    ...req.body,
    user: req.user._id,
    order: await topOrder(req.user._id, req.body.status), // new cards land at the top of their column
    statusHistory: [{ status: req.body.status }],
  });
  res.status(201).json({ success: true, data: { application } });
});

export const updateApplication = asyncHandler(async (req, res) => {
  const application = await findOwned(req.params.id, req.user._id);
  const previousStatus = application.status;
  const previousFollowUp = application.followUpDate?.getTime() ?? null;

  application.set(req.body);
  // A new follow-up date should get its own reminder (saving the same date again must not).
  if ((application.followUpDate?.getTime() ?? null) !== previousFollowUp) application.followUpReminderSentAt = null;
  if (req.body.status && req.body.status !== previousStatus) {
    application.statusHistory.push({ status: req.body.status });
    application.order = await topOrder(req.user._id, req.body.status);
  }
  await application.save();

  res.json({ success: true, data: { application } });
});

export const deleteApplication = asyncHandler(async (req, res) => {
  const application = await findOwned(req.params.id, req.user._id);
  await Promise.all([
    application.deleteOne(),
    Interview.deleteMany({ application: application._id, user: req.user._id }), // no orphaned interviews
    ResumeCheck.updateMany({ application: application._id, user: req.user._id }, { $set: { application: null } }), // keep the checks, drop the link
  ]);
  res.json({ success: true, data: { id: req.params.id } });
});

export const getStats = asyncHandler(async (req, res) => {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [groups, appliedThisWeek, upcomingInterviews] = await Promise.all([
    Application.aggregate([
      { $match: { user: req.user._id } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Application.countDocuments({ user: req.user._id, appliedDate: { $gte: weekAgo } }),
    Interview.countDocuments({ user: req.user._id, status: 'Scheduled', scheduledAt: { $gte: now } }),
  ]);

  res.json({ success: true, data: { ...summarizeCounts(groups, appliedThisWeek), upcomingInterviews } });
});

/** Lightweight list for dropdowns (for example choosing an application when scheduling an interview). */
export const listOptions = asyncHandler(async (req, res) => {
  const items = await Application.find({ user: req.user._id })
    .select('company role status')
    .sort({ company: 1 })
    .collation({ locale: 'en', strength: 2 })
    .limit(500);
  res.json({ success: true, data: { items } });
});

/** All applications grouped by stage, in saved order, with each card's next interview. */
export const getBoard = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  await ensureOrders(userId);

  const filter = buildFilter(userId, req.query);
  const [applications, upcoming] = await Promise.all([
    Application.find(filter).sort({ order: 1, _id: -1 }).limit(500),
    Interview.find({ user: userId, status: 'Scheduled', scheduledAt: { $gte: new Date() } })
      .sort({ scheduledAt: 1 })
      .select('application scheduledAt')
      .lean(),
  ]);

  // Sorted soonest first, so the first interview seen for an application is its next one.
  const nextByApplication = new Map();
  for (const interview of upcoming) {
    const key = String(interview.application);
    if (!nextByApplication.has(key)) nextByApplication.set(key, interview.scheduledAt);
  }
  const columns = Object.fromEntries(STATUSES.map((s) => [s, []]));
  for (const application of applications) {
    columns[application.status].push({
      ...application.toJSON(),
      nextInterviewAt: nextByApplication.get(String(application._id)) ?? null,
    });
  }

  res.json({ success: true, data: { columns, total: applications.length } });
});

/** Moves a card to a stage and position. Only the moved card is rewritten unless the column needs renumbering. */
export const moveApplication = asyncHandler(async (req, res) => {
  const { status, prevId = null, nextId = null } = req.body;
  const userId = req.user._id;

  const moved = await findOwned(req.params.id, userId);
  const movedId = String(moved._id);

  const stale = () =>
    ApiError.conflict('The board changed. Refresh and try again.', { code: 'BOARD_STALE' });
  if (prevId === movedId || nextId === movedId) throw stale();

  // The neighbours must be real cards in the destination column that belong to this user.
  const [prev, next] = await Promise.all([
    prevId ? Application.findOne({ _id: prevId, user: userId, status }) : null,
    nextId ? Application.findOne({ _id: nextId, user: userId, status }) : null,
  ]);
  if ((prevId && !prev) || (nextId && !next)) throw stale();

  const prevOrder = prev?.order ?? null;
  const nextOrder = next?.order ?? null;
  const missingOrder = (prev && prev.order == null) || (next && next.order == null);

  let order = computeOrder(prevOrder, nextOrder);

  if (missingOrder || needsRebalance(prevOrder, nextOrder)) {
    // No room between the neighbours: renumber the whole destination column with even spacing.
    const column = await Application.find({ user: userId, status, _id: { $ne: moved._id } })
      .sort({ order: 1, _id: -1 })
      .select('_id');
    const ids = insertIntoOrder(column.map((d) => String(d._id)), movedId, prevId, nextId);
    const assigned = assignOrders(ids);

    const others = assigned.filter((a) => a.id !== movedId);
    if (others.length) {
      await Application.bulkWrite(
        others.map((a) => ({ updateOne: { filter: { _id: a.id, user: userId }, update: { $set: { order: a.order } } } })),
        { timestamps: false }
      );
    }
    order = assigned.find((a) => a.id === movedId).order;
  }

  if (moved.status !== status) moved.statusHistory.push({ status });
  moved.status = status;
  moved.order = order;
  await moved.save();

  res.json({ success: true, data: { application: moved } });
});
