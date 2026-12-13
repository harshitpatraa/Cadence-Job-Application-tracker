import { z } from 'zod';

export const updateSettingsSchema = z.object({
  reminders: z
    .object({
      enabled: z.boolean(),
      followUps: z.boolean(),
      interviews: z.boolean(),
      interviewLeadHours: z.number().int().min(1).max(72),
    })
    .partial()
    .refine((r) => Object.keys(r).length > 0, { message: 'Send at least one setting to update' }),
});
