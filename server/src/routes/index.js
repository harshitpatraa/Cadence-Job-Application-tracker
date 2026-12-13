import { Router } from 'express';
import analyticsRoutes from './analytics.routes.js';
import applicationRoutes from './application.routes.js';
import authRoutes from './auth.routes.js';
import interviewRoutes from './interview.routes.js';
import resumeRoutes from './resume.routes.js';
import settingsRoutes from './settings.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, data: { status: 'ok', uptime: process.uptime() } });
});

router.use('/auth', authRoutes);
router.use('/applications', applicationRoutes);
router.use('/interviews', interviewRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/resume-checks', resumeRoutes);
router.use('/settings', settingsRoutes);

export default router;
