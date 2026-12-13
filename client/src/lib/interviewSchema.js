import { z } from 'zod';
import { INTERVIEW_MODES, INTERVIEW_OUTCOMES, INTERVIEW_STATUSES, INTERVIEW_TYPES } from './constants';
import { isHttpUrl } from './applicationSchema';

const optional = (max) => z.string().trim().max(max, `Use ${max} characters or fewer`);

export const interviewSchema = z.object({
  application: z.string().min(1, 'Choose an application'),
  round: z.string().trim().min(1, 'Enter the round name').max(80, 'Use 80 characters or fewer'),
  type: z.enum(INTERVIEW_TYPES),
  mode: z.enum(INTERVIEW_MODES),
  scheduledAt: z.string().min(1, 'Choose a date and time'),
  meetingLink: z
    .string()
    .trim()
    .max(500, 'Use 500 characters or fewer')
    .refine((v) => v === '' || isHttpUrl(v), 'Enter a full link starting with https://'),
  interviewer: optional(120),
  status: z.enum(INTERVIEW_STATUSES),
  outcome: z.enum(INTERVIEW_OUTCOMES),
  prepNotes: optional(2000),
  questionsAsked: optional(2000),
});

/** Form values -> API body. The picker time is local, so send it as an unambiguous UTC timestamp. */
export function toInterviewPayload(values) {
  const body = Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const trimmed = typeof value === 'string' ? value.trim() : value;
      return [key, trimmed === '' ? null : trimmed];
    })
  );
  body.scheduledAt = new Date(values.scheduledAt).toISOString();
  return body;
}
