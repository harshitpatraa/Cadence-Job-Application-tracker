import { z } from 'zod';
import { blankToNull, optionalText } from './application.validators.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Choose a valid application');

const shared = {
  jobTitle: optionalText(120),
  jobDescription: optionalText(10_000),
  application: z.preprocess(blankToNull, objectId.nullable().optional()),
};

// `text` is the pasted resume; when a file is uploaded instead, it is left out.
export const createResumeCheckSchema = z.object({
  ...shared,
  text: z.preprocess(blankToNull, z.string().max(30_000, 'Use 30,000 characters or fewer').nullable().optional()),
});

export const rescoreResumeCheckSchema = z.object(shared);

export const listResumeChecksQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
