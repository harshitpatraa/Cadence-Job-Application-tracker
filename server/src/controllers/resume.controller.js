import mongoose from 'mongoose';
import { Application } from '../models/Application.js';
import { ResumeCheck } from '../models/ResumeCheck.js';
import { paginationMeta } from '../services/applicationQuery.js';
import { latexToText, looksLikeLatex } from '../services/resume/latex.js';
import { MAX_TEXT_CHARS, cleanFileName, extractResumeText } from '../services/resume/parser.js';
import { scoreResume } from '../services/resume/score.js';
import { normalizeText } from '../services/resume/text.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const POPULATE = { path: 'application', select: 'company role status' };

async function findOwned(id, userId, { withText = false } = {}) {
  const notFound = () => ApiError.notFound('Resume check not found', { code: 'RESUME_CHECK_NOT_FOUND' });
  if (!mongoose.isValidObjectId(id)) throw notFound();
  const query = ResumeCheck.findOne({ _id: id, user: userId });
  if (withText) query.select('+resumeText');
  const check = await query;
  if (!check) throw notFound();
  return check;
}

async function assertOwnsApplication(applicationId, userId) {
  if (!applicationId) return;
  const owned = await Application.exists({ _id: applicationId, user: userId });
  if (!owned) throw ApiError.notFound('Application not found', { code: 'APPLICATION_NOT_FOUND' });
}

async function saveCheck({ userId, fileName, fileType, pages, sourceInfo = null, text, jobTitle, jobDescription, application }) {
  const result = scoreResume({ text, pages, fileType, jobDescription, sourceInfo });
  const check = await ResumeCheck.create({
    user: userId,
    application: application ?? null,
    fileName,
    fileType,
    pages,
    sourceInfo,
    jobTitle,
    jobDescription,
    resumeText: text,
    score: result.score,
    label: result.label,
    result,
  });
  await check.populate(POPULATE);
  return check;
}

/** Accepts either an uploaded file (field "resume") or pasted text (field "text"). */
export const createResumeCheck = asyncHandler(async (req, res) => {
  const { text: pasted, jobTitle, jobDescription, application } = req.body;
  await assertOwnsApplication(application, req.user._id);

  let text;
  let fileType = 'paste';
  let pages = null;
  let fileName = null;
  let sourceInfo = null;

  if (req.file) {
    ({ text, fileType, pages, sourceInfo } = await extractResumeText({ buffer: req.file.buffer, originalName: req.file.originalname }));
    fileName = cleanFileName(req.file.originalname);
  } else if (pasted) {
    if (looksLikeLatex(pasted)) {
      // Pasted LaTeX source is converted the same way as an uploaded .tex file.
      ({ text, info: sourceInfo } = latexToText(pasted));
      fileType = 'tex';
      text = normalizeText(text).slice(0, MAX_TEXT_CHARS);
    } else {
      text = normalizeText(pasted).slice(0, MAX_TEXT_CHARS);
    }
  } else {
    throw ApiError.badRequest('Upload a resume or paste its text.', {
      code: 'RESUME_REQUIRED',
      errors: [{ field: 'resume', message: 'Upload a resume or paste its text.' }],
    });
  }

  const check = await saveCheck({ userId: req.user._id, fileName, fileType, pages, sourceInfo, text, jobTitle, jobDescription, application });
  res.status(201).json({ success: true, data: { check } });
});

/** Re-checks a saved resume against a different job, without uploading it again. */
export const rescoreResumeCheck = asyncHandler(async (req, res) => {
  const source = await findOwned(req.params.id, req.user._id, { withText: true });
  const { jobTitle, jobDescription, application } = req.body;
  await assertOwnsApplication(application, req.user._id);

  const check = await saveCheck({
    userId: req.user._id,
    fileName: source.fileName,
    fileType: source.fileType,
    pages: source.pages,
    sourceInfo: source.sourceInfo,
    text: source.resumeText,
    jobTitle,
    jobDescription,
    application,
  });
  res.status(201).json({ success: true, data: { check } });
});

export const listResumeChecks = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };

  const [items, total] = await Promise.all([
    ResumeCheck.find(filter)
      .select('-result -jobDescription') // the list only needs a summary
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(POPULATE),
    ResumeCheck.countDocuments(filter),
  ]);

  res.json({ success: true, data: { items, pagination: paginationMeta(page, limit, total) } });
});

export const getResumeCheck = asyncHandler(async (req, res) => {
  const check = await findOwned(req.params.id, req.user._id);
  await check.populate(POPULATE);
  res.json({ success: true, data: { check } });
});

export const deleteResumeCheck = asyncHandler(async (req, res) => {
  const check = await findOwned(req.params.id, req.user._id);
  await check.deleteOne();
  res.json({ success: true, data: { id: req.params.id } });
});
