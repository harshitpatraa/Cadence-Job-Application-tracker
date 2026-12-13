import { z } from 'zod';
import {
  INTERVIEW_MODES,
  INTERVIEW_OUTCOMES,
  INTERVIEW_STATUS_VALUES,
  INTERVIEW_TYPES,
} from '../constants/application.js';
import { optionalLink, optionalText } from './application.validators.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Choose an application');

const fields = {
  application: objectId,
  round: z.string().trim().min(1, 'Enter the round name').max(80, 'Use 80 characters or fewer'),
  type: z.enum(INTERVIEW_TYPES),
  scheduledAt: z.coerce.date({ error: 'Choose a valid date and time' }),
  mode: z.enum(INTERVIEW_MODES),
  meetingLink: optionalLink,
  interviewer: optionalText(120),
  status: z.enum(INTERVIEW_STATUS_VALUES),
  outcome: z.enum(INTERVIEW_OUTCOMES),
  prepNotes: optionalText(2000),
  questionsAsked: optionalText(2000),
};

export const createInterviewSchema = z.object({
  ...fields,
  type: fields.type.default('Technical'),
  mode: fields.mode.default('Online'),
  status: fields.status.default('Scheduled'),
  outcome: fields.outcome.default('Pending'),
});

export const updateInterviewSchema = z
  .object(fields)
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one field to update' });

export const listInterviewsQuerySchema = z.object({
  when: z.enum(['upcoming', 'past', 'all']).default('upcoming'),
  application: objectId.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
