import { Router } from 'express';
import {
  createInterview,
  deleteInterview,
  listInterviews,
  updateInterview,
} from '../controllers/interview.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createInterviewSchema,
  listInterviewsQuerySchema,
  updateInterviewSchema,
} from '../validators/interview.validators.js';

const router = Router();

router.use(requireAuth);

router.get('/', validate(listInterviewsQuerySchema, 'query'), listInterviews);
router.post('/', validate(createInterviewSchema), createInterview);
router.patch('/:id', validate(updateInterviewSchema), updateInterview);
router.delete('/:id', deleteInterview);

export default router;
