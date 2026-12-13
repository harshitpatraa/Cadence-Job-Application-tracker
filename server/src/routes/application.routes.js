import { Router } from 'express';
import {
  createApplication,
  deleteApplication,
  getApplication,
  getBoard,
  getStats,
  listApplications,
  listOptions,
  moveApplication,
  updateApplication,
} from '../controllers/application.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  boardQuerySchema,
  createApplicationSchema,
  listQuerySchema,
  moveApplicationSchema,
  updateApplicationSchema,
} from '../validators/application.validators.js';

const router = Router();

router.use(requireAuth); // every route below is private

// Fixed paths must come before '/:id' so they are not mistaken for an id.
router.get('/stats', getStats);
router.get('/options', listOptions);
router.get('/board', validate(boardQuerySchema, 'query'), getBoard);

router.get('/', validate(listQuerySchema, 'query'), listApplications);
router.post('/', validate(createApplicationSchema), createApplication);
router.get('/:id', getApplication);
router.patch('/:id', validate(updateApplicationSchema), updateApplication);
router.patch('/:id/move', validate(moveApplicationSchema), moveApplication);
router.delete('/:id', deleteApplication);

export default router;
