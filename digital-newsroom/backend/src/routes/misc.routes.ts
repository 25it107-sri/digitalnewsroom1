import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';

export const auditRouter = Router();
auditRouter.use(authenticate, requireRole('ADMINISTRATOR', 'EDITOR_IN_CHIEF'));

auditRouter.get('/', async (req, res, next) => {
  try {
    const { entityType, entityId, action } = req.query as Record<string, string>;
    const logs = await prisma.auditLog.findMany({
      where: {
        entityType: entityType || undefined,
        entityId: entityId || undefined,
        action: action ? { contains: action } : undefined,
      },
      include: { actor: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    res.json(logs);
  } catch (err) {
    next(err);
  }
});

export const notificationRouter = Router();
notificationRouter.use(authenticate);

notificationRouter.get('/', async (req, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      where: { userId: req.user!.sub },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(items);
  } catch (err) {
    next(err);
  }
});

notificationRouter.post('/read', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.sub, id: req.body?.id ? req.body.id : undefined },
      data: { read: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/** Role-aware dashboard payload - one round trip for the whole home screen. */
export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

dashboardRouter.get('/', async (req, res, next) => {
  try {
    const me = req.user!;
    const mineOnly = me.role === 'REPORTER' ? { authorId: me.sub } : {};

    const [
      assignments,
      inProgress,
      awaitingReview,
      awaitingLegal,
      approved,
      scheduled,
      published,
      breaking,
      recent,
      deadlines,
      notifications,
      reviewTasks,
    ] = await Promise.all([
      prisma.assignment.count({ where: me.role === 'REPORTER' ? { reporterId: me.sub } : {} }),
      prisma.story.count({ where: { status: { in: ['DRAFT', 'IN_SUB_EDIT'] }, ...mineOnly } }),
      prisma.story.count({ where: { status: { in: ['IN_SECTION_REVIEW', 'AWAITING_FINAL_APPROVAL'] }, ...mineOnly } }),
      prisma.story.count({ where: { status: 'IN_LEGAL_REVIEW' } }),
      prisma.story.count({ where: { status: 'APPROVED' } }),
      prisma.story.count({ where: { status: 'SCHEDULED' } }),
      prisma.story.count({ where: { status: 'PUBLISHED' } }),
      prisma.story.count({ where: { isBreaking: true, status: { not: 'KILLED' } } }),
      prisma.workflowState.findMany({
        include: {
          actor: { select: { fullName: true } },
          story: { select: { id: true, headline: true, isBreaking: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      prisma.assignment.findMany({
        where: {
          deadline: { gte: new Date() },
          status: { notIn: ['COMPLETED'] },
          ...(me.role === 'REPORTER' ? { reporterId: me.sub } : {}),
        },
        include: { reporter: { select: { fullName: true } }, section: true },
        orderBy: { deadline: 'asc' },
        take: 8,
      }),
      prisma.notification.findMany({ where: { userId: me.sub, read: false }, orderBy: { createdAt: 'desc' }, take: 10 }),
      prisma.reviewTask.findMany({
        where: { completed: false },
        include: { story: { select: { id: true, headline: true } } },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    // The task list is what this role is actually waiting on.
    const queueFor: Record<string, any> = {
      REPORTER: { authorId: me.sub, status: { in: ['DRAFT', 'IN_SUB_EDIT'] } },
      SUB_EDITOR: { status: 'IN_SUB_EDIT' },
      SECTION_EDITOR: { status: { in: ['IN_SECTION_REVIEW', 'APPROVED'] } },
      LEGAL_REVIEWER: { status: 'IN_LEGAL_REVIEW' },
      EDITOR_IN_CHIEF: { status: 'AWAITING_FINAL_APPROVAL' },
      ADMINISTRATOR: { status: { in: ['IN_SECTION_REVIEW', 'AWAITING_FINAL_APPROVAL'] } },
    };

    const tasks = await prisma.story.findMany({
      where: queueFor[me.role],
      include: { section: true, author: { select: { fullName: true } } },
      orderBy: [{ isBreaking: 'desc' }, { updatedAt: 'asc' }],
      take: 10,
    });

    res.json({
      cards: {
        assignments,
        inProgress,
        awaitingReview,
        awaitingLegal,
        approved,
        scheduled,
        published,
        breaking,
      },
      tasks,
      recent,
      deadlines,
      notifications,
      reviewTasks,
    });
  } catch (err) {
    next(err);
  }
});
