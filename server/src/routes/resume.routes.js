import { Router } from 'express';
import multer from 'multer';
import {
  createResumeCheck,
  deleteResumeCheck,
  getResumeCheck,
  listResumeChecks,
  rescoreResumeCheck,
} from '../controllers/resume.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { resumeLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { ApiError } from '../utils/ApiError.js';
import { MAX_FILE_BYTES } from '../services/resume/parser.js';
import {
  createResumeCheckSchema,
  listResumeChecksQuerySchema,
  rescoreResumeCheckSchema,
} from '../validators/resume.validators.js';

const router = Router();

// Files are read from memory and never written to disk. Only the extracted text is saved.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 8, fieldSize: 64 * 1024, parts: 12 },
});

// Reads the upload. Limit problems keep their own message; any other parsing failure is a bad request, not a server error.
const readUpload = (req, res, next) =>
  upload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err.name === 'MulterError') return next(err);
    next(ApiError.badRequest('The upload could not be read. Try again with a PDF, DOCX or TXT file.', { code: 'BAD_UPLOAD', errors: [{ field: 'resume', message: 'The upload could not be read.' }] }));
  });

router.use(requireAuth); // signed-in people only, checked before any upload is read

router.get('/', validate(listResumeChecksQuerySchema, 'query'), listResumeChecks);
router.post('/', resumeLimiter, readUpload, validate(createResumeCheckSchema), createResumeCheck);
router.get('/:id', getResumeCheck);
router.post('/:id/rescore', resumeLimiter, validate(rescoreResumeCheckSchema), rescoreResumeCheck);
router.delete('/:id', deleteResumeCheck);

export default router;
