import { Router } from 'express';
import { getSettings, runRemindersNow, sendTestEmail, updateSettings } from '../controllers/settings.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { updateSettingsSchema } from '../validators/settings.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', getSettings);
router.patch('/', validate(updateSettingsSchema), updateSettings);
// These send real email, so they share the strict limiter used for sign-in.
router.post('/test-email', authLimiter, sendTestEmail);
router.post('/run-reminders', authLimiter, runRemindersNow);

export default router;
