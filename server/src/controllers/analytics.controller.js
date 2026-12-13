import { Application } from '../models/Application.js';
import { buildAnalytics } from '../services/analytics.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAnalytics = asyncHandler(async (req, res) => {
  // Only the fields the calculations need; a person's applications number in the hundreds at most.
  const applications = await Application.find({ user: req.user._id })
    .select('status statusHistory.status appliedDate createdAt updatedAt source jobType')
    .limit(5000)
    .lean();

  res.json({ success: true, data: buildAnalytics(applications, { range: req.query.range }) });
});
