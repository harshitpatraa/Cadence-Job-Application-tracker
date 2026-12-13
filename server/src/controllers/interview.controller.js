import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { Interview } from '../models/Interview.js';
import { paginationMeta } from '../services/applicationQuery.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const POPULATE = { path: 'application', select: 'company role status' };

async function findOwned(id, userId) {
  const notFound = () => ApiError.notFound('Interview not found', { code: 'INTERVIEW_NOT_FOUND' });
  if (!mongoose.isValidObjectId(id)) throw notFound();
  const interview = await Interview.findOne({ _id: id, user: userId });
  if (!interview) throw notFound();
  return interview;
}

async function assertOwnsApplication(applicationId, userId) {
  const owned = await Application.exists({ _id: applicationId, user: userId });
  if (!owned) throw ApiError.notFound('Application not found', { code: 'APPLICATION_NOT_FOUND' });
}

export const listInterviews = asyncHandler(async (req, res) => {
  const { when, application, page, limit } = req.query;
  const now = new Date();

  const filter = { user: req.user._id };
  if (application) filter.application = application;
  // Upcoming: still scheduled and in the future. Past: everything else (done, cancelled, or overdue).
  if (when === 'upcoming') Object.assign(filter, { status: 'Scheduled', scheduledAt: { $gte: now } });
  if (when === 'past') filter.$or = [{ status: { $ne: 'Scheduled' } }, { scheduledAt: { $lt: now } }];

  const direction = when === 'upcoming' ? 1 : -1;

  const [items, total] = await Promise.all([
    Interview.find(filter)
      .sort({ scheduledAt: direction, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(POPULATE),
    Interview.countDocuments(filter),
  ]);

  res.json({ success: true, data: { items, pagination: paginationMeta(page, limit, total) } });
});

export const createInterview = asyncHandler(async (req, res) => {
  await assertOwnsApplication(req.body.application, req.user._id);
  const interview = await Interview.create({ ...req.body, user: req.user._id });
  await interview.populate(POPULATE);
  res.status(201).json({ success: true, data: { interview } });
});

export const updateInterview = asyncHandler(async (req, res) => {
  const interview = await findOwned(req.params.id, req.user._id);
  if (req.body.application && String(req.body.application) !== String(interview.application)) {
    await assertOwnsApplication(req.body.application, req.user._id);
  }
  const previousTime = interview.scheduledAt.getTime();
  interview.set(req.body);
  if (interview.scheduledAt.getTime() !== previousTime) interview.reminderSentAt = null; // rescheduled: remind again
  await interview.save();
  await interview.populate(POPULATE);
  res.json({ success: true, data: { interview } });
});

export const deleteInterview = asyncHandler(async (req, res) => {
  const interview = await findOwned(req.params.id, req.user._id);
  await interview.deleteOne();
  res.json({ success: true, data: { id: req.params.id } });
});
