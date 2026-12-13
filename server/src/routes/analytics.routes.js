import { Router } from 'express';
import { z } from 'zod';
import { getAnalytics } from '../controllers/analytics.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

const querySchema = z.object({ range: z.enum(['30d', '90d', '12m', 'all']).default('90d') });

router.get('/', requireAuth, validate(querySchema, 'query'), getAnalytics);

export default router;
