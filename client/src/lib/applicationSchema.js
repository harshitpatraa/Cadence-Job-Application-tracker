import { z } from 'zod';
import { JOB_TYPES, STATUSES, WORK_MODES } from './constants';

const optional = (max) => z.string().trim().max(max, `Use ${max} characters or fewer`);

export const isHttpUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

export const applicationSchema = z.object({
  company: z.string().trim().min(1, 'Enter the company name').max(120, 'Use 120 characters or fewer'),
  role: z.string().trim().min(1, 'Enter the role').max(120, 'Use 120 characters or fewer'),
  status: z.enum(STATUSES),
  jobType: z.enum(JOB_TYPES),
  workMode: z.enum(WORK_MODES),
  location: optional(120),
  source: optional(80),
  salary: optional(60),
  link: z
    .string()
    .trim()
    .max(500, 'Use 500 characters or fewer')
    .refine((v) => v === '' || isHttpUrl(v), 'Enter a full link starting with https://'),
  appliedDate: z.string(),
  followUpDate: z.string(),
  notes: optional(2000),
});

/** Form values -> API body. Empty strings become null so a cleared field is cleared on the server too. */
export function toPayload(values) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const trimmed = typeof value === 'string' ? value.trim() : value;
      return [key, trimmed === '' ? null : trimmed];
    })
  );
}
