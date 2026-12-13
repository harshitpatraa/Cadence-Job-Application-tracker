import { z } from 'zod';
import { JOB_TYPES, SORT_FIELDS, STATUSES, WORK_MODES } from '../constants/application.js';

// HTML forms send '' for empty inputs; treat that as "no value" so a field can be cleared with null.
export const blankToNull = (v) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const optionalText = (max) =>
  z.preprocess(blankToNull, z.string().trim().max(max, `Use ${max} characters or fewer`).nullable().optional());

export const optionalDate = z.preprocess(
  blankToNull,
  z.coerce.date({ error: 'Enter a valid date' }).nullable().optional()
);

export const optionalLink = z.preprocess(
  blankToNull,
  z
    .string()
    .trim()
    .max(500, 'Use 500 characters or fewer')
    .refine((v) => {
      try {
        return ['http:', 'https:'].includes(new URL(v).protocol); // blocks javascript: and other schemes
      } catch {
        return false;
      }
    }, 'Enter a full link starting with https://')
    .nullable()
    .optional()
);

const fields = {
  company: z.string().trim().min(1, 'Enter the company name').max(120, 'Use 120 characters or fewer'),
  role: z.string().trim().min(1, 'Enter the role').max(120, 'Use 120 characters or fewer'),
  status: z.enum(STATUSES),
  jobType: z.enum(JOB_TYPES),
  workMode: z.enum(WORK_MODES),
  location: optionalText(120),
  source: optionalText(80),
  link: optionalLink,
  salary: optionalText(60),
  appliedDate: optionalDate,
  followUpDate: optionalDate,
  notes: optionalText(2000),
};

export const createApplicationSchema = z.object({
  ...fields,
  status: fields.status.default('Applied'),
  jobType: fields.jobType.default('Internship'),
  workMode: fields.workMode.default('On-site'),
});

export const updateApplicationSchema = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to update' });

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const boardQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  jobType: z.enum(JOB_TYPES).optional(),
});

// prevId and nextId are the cards directly above and below the drop position in the destination column.
export const moveApplicationSchema = z.object({
  status: z.enum(STATUSES),
  prevId: objectId.nullable().optional(),
  nextId: objectId.nullable().optional(),
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  q: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
  jobType: z.enum(JOB_TYPES).optional(),
  sortBy: z.enum(SORT_FIELDS).default('updatedAt'),
  sortDir: z.enum(['asc', 'desc']).default('desc'),
});
