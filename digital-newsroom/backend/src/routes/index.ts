import { Router } from 'express';
import { authRouter } from './auth.routes';
import { roleRouter, userRouter } from './user.routes';
import { sectionRouter } from './section.routes';
import { assignmentRouter } from './assignment.routes';
import { storyRouter } from './story.routes';
import { legalRouter } from './legal.routes';
import { mediaRouter } from './media.routes';
import { scheduleRouter } from './schedule.routes';
import { correctionRouter } from './correction.routes';
import { analyticsRouter } from './analytics.routes';
import { auditRouter, dashboardRouter, notificationRouter } from './misc.routes';
import { dbProblem } from '../lib/prisma';
import { publicRouter } from './public.routes';

export const api = Router();

/** Always answers, so the frontend can tell "API down" from "database down". */
api.get('/health', (_req, res) => {
  const problem = dbProblem();
  res.json({
    ok: !problem,
    time: new Date().toISOString(),
    database: problem ? { status: 'unavailable', ...problem } : { status: 'ready' },
  });
});

/**
 * With the database unusable every route below would fail the same way.
 * Answer once, in plain language, instead of letting each one throw.
 */
api.use((req, res, next) => {
  const problem = dbProblem();
  if (!problem) return next();
  res.status(503).json({ error: `${problem.message} ${problem.hint}`, code: problem.code });
});

api.use('/public', publicRouter);
api.use('/auth', authRouter);
api.use('/users', userRouter);
api.use('/roles', roleRouter);
api.use('/sections', sectionRouter);
api.use('/assignments', assignmentRouter);
api.use('/stories', storyRouter);
api.use('/legal', legalRouter);
api.use('/media', mediaRouter);
api.use('/schedules', scheduleRouter);
api.use('/corrections', correctionRouter);
api.use('/analytics', analyticsRouter);
api.use('/audit-logs', auditRouter);
api.use('/notifications', notificationRouter);
api.use('/dashboard', dashboardRouter);
