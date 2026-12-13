import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { invalidatePublicCache } from '../lib/public-cache';
import { transition } from '../services/workflow';

export const legalRouter = Router();
legalRouter.use(authenticate);

/** The legal desk only sees what has been flagged for it. */
legalRouter.get('/queue', requireRole('LEGAL_REVIEWER', 'EDITOR_IN_CHIEF', 'SECTION_EDITOR'), async (_req, res, next) => {
  try {
    const stories = await prisma.story.findMany({
      where: { legallySensitive: true, status: { in: ['IN_LEGAL_REVIEW', 'AWAITING_FINAL_APPROVAL'] } },
      include: {
        author: { select: { fullName: true } },
        section: true,
        legalReviews: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: [{ isBreaking: 'desc' }, { updatedAt: 'asc' }],
    });
    res.json(stories);
  } catch (err) {
    next(err);
  }
});

const decisionInput = z.object({
  decision: z.enum(['CLEARED', 'REJECTED']),
  note: z.string().min(1, 'Record the reasoning for the newsroom'),
});

legalRouter.post('/:storyId/decision', requireRole('LEGAL_REVIEWER', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const { decision, note } = decisionInput.parse(req.body);

    const open = await prisma.legalReview.findFirst({
      where: { storyId: req.params.storyId, decision: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });

    const review = open
      ? await prisma.legalReview.update({
          where: { id: open.id },
          data: { decision, note, reviewerId: req.user!.sub, decidedAt: new Date() },
        })
      : await prisma.legalReview.create({
          data: { storyId: req.params.storyId, decision, note, reviewerId: req.user!.sub, decidedAt: new Date() },
        });

    await prisma.story.update({
      where: { id: req.params.storyId },
      data: { legalClearedAt: decision === 'CLEARED' ? new Date() : null },
    });
    invalidatePublicCache();

    await recordAudit({
      actorId: req.user!.sub,
      action: `legal.${decision.toLowerCase()}`,
      entityType: 'Story',
      entityId: req.params.storyId,
      metadata: { note },
    });

    const actor = { id: req.user!.sub, role: req.user!.role, sectionId: req.user!.sectionId };
    const story = await transition({
      storyId: req.params.storyId,
      to: decision === 'CLEARED' ? 'AWAITING_FINAL_APPROVAL' : 'IN_SECTION_REVIEW',
      actor,
      note: `Legal ${decision.toLowerCase()}: ${note}`,
      ip: req.ip,
    });

    res.json({ review, story });
  } catch (err) {
    next(err);
  }
});
