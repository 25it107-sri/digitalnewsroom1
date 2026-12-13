import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { badRequest, conflict } from '../lib/errors';
import { assertPublishable, transition } from '../services/workflow';
import { runSchedulerTick } from '../services/scheduler';

export const scheduleRouter = Router();
scheduleRouter.use(authenticate);

scheduleRouter.get('/', async (_req, res, next) => {
  try {
    const schedules = await prisma.publishSchedule.findMany({
      include: {
        story: { include: { section: true, author: { select: { fullName: true } } } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { publishAt: 'asc' },
    });
    res.json(schedules);
  } catch (err) {
    next(err);
  }
});

const scheduleInput = z.object({
  storyId: z.string().uuid(),
  publishAt: z.coerce.date(),
});

/** Validates approval, legal clearance, embargo and media rights up front. */
scheduleRouter.post('/', requireRole('SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const { storyId, publishAt } = scheduleInput.parse(req.body);
    if (publishAt.getTime() < Date.now() - 60_000) {
      throw badRequest('Pick a time in the future, or publish now instead');
    }

    const story = await prisma.story.findUniqueOrThrow({ where: { id: storyId } });
    if (story.embargoUntil && publishAt < story.embargoUntil) {
      throw conflict(
        `This story is embargoed until ${story.embargoUntil.toLocaleString()}. Schedule it after that.`,
        'EMBARGOED',
      );
    }
    // Everything except the clock has to be in order before we queue it.
    await assertPublishable(storyId, story.embargoUntil ?? publishAt);

    const schedule = await prisma.publishSchedule.create({
      data: { storyId, publishAt, createdById: req.user!.sub },
    });

    if (story.status !== 'SCHEDULED') {
      await transition({
        storyId,
        to: 'SCHEDULED',
        actor: { id: req.user!.sub, role: req.user!.role, sectionId: req.user!.sectionId },
        note: `Scheduled for ${publishAt.toISOString()}`,
        ip: req.ip,
      });
    }

    await recordAudit({
      actorId: req.user!.sub,
      action: 'schedule.create',
      entityType: 'PublishSchedule',
      entityId: schedule.id,
      metadata: { publishAt },
    });
    res.status(201).json(schedule);
  } catch (err) {
    next(err);
  }
});

scheduleRouter.delete('/:id', requireRole('SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const schedule = await prisma.publishSchedule.update({
      where: { id: req.params.id },
      data: { state: 'CANCELLED' },
    });
    await transition({
      storyId: schedule.storyId,
      to: 'APPROVED',
      actor: { id: req.user!.sub, role: req.user!.role, sectionId: req.user!.sectionId },
      note: 'Schedule cancelled',
    }).catch(() => undefined);
    res.json(schedule);
  } catch (err) {
    next(err);
  }
});

/** Manual tick, useful in demos and for ops. */
scheduleRouter.post('/run', requireRole('ADMINISTRATOR', 'EDITOR_IN_CHIEF'), async (_req, res, next) => {
  try {
    const processed = await runSchedulerTick();
    res.json({ processed });
  } catch (err) {
    next(err);
  }
});
