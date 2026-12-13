import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';

export const assignmentRouter = Router();
assignmentRouter.use(authenticate);

assignmentRouter.get('/', async (req, res, next) => {
  try {
    const { status, sectionId, mine } = req.query as Record<string, string>;
    const where: any = {};
    if (status) where.status = status;
    if (sectionId) where.sectionId = sectionId;
    // Reporters see their own desk; editors see the whole board.
    if (mine === 'true' || req.user!.role === 'REPORTER') where.reporterId = req.user!.sub;

    const assignments = await prisma.assignment.findMany({
      where,
      include: {
        section: true,
        reporter: { select: { id: true, fullName: true } },
        createdBy: { select: { id: true, fullName: true } },
        stories: { select: { id: true, headline: true, status: true } },
      },
      orderBy: [{ deadline: 'asc' }, { createdAt: 'desc' }],
    });
    res.json(assignments);
  } catch (err) {
    next(err);
  }
});

const assignmentInput = z.object({
  title: z.string().min(3, 'Give the assignment a working title'),
  brief: z.string().optional(),
  sectionId: z.string().uuid(),
  reporterId: z.string().uuid().nullable().optional(),
  deadline: z.coerce.date().nullable().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  status: z.enum(['PLANNED', 'ASSIGNED', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED']).optional(),
});

assignmentRouter.post('/', requireRole('SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'), async (req, res, next) => {
  try {
    const input = assignmentInput.parse(req.body);
    const assignment = await prisma.assignment.create({
      data: {
        ...input,
        status: input.status ?? (input.reporterId ? 'ASSIGNED' : 'PLANNED'),
        createdById: req.user!.sub,
      },
    });
    if (input.reporterId) {
      await prisma.notification.create({
        data: {
          userId: input.reporterId,
          title: `New assignment: ${input.title}`,
          link: `/assignments/${assignment.id}`,
        },
      });
    }
    await recordAudit({
      actorId: req.user!.sub,
      action: 'assignment.create',
      entityType: 'Assignment',
      entityId: assignment.id,
    });
    res.status(201).json(assignment);
  } catch (err) {
    next(err);
  }
});

assignmentRouter.patch('/:id', async (req, res, next) => {
  try {
    const input = assignmentInput.partial().parse(req.body);
    const existing = await prisma.assignment.findUniqueOrThrow({ where: { id: req.params.id } });

    // Reporters may only move their own assignment along the status track.
    if (req.user!.role === 'REPORTER') {
      if (existing.reporterId !== req.user!.sub) {
        return res.status(403).json({ error: 'That assignment belongs to another reporter' });
      }
      const allowed = ['ASSIGNED', 'IN_PROGRESS', 'SUBMITTED'];
      if (!input.status || !allowed.includes(input.status)) {
        return res.status(403).json({ error: 'You can only change the assignment status' });
      }
      const updated = await prisma.assignment.update({
        where: { id: req.params.id },
        data: { status: input.status },
      });
      return res.json(updated);
    }

    const updated = await prisma.assignment.update({ where: { id: req.params.id }, data: input });
    await recordAudit({
      actorId: req.user!.sub,
      action: 'assignment.update',
      entityType: 'Assignment',
      entityId: updated.id,
      metadata: input as any,
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});
