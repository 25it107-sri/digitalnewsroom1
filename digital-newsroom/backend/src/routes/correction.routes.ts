import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { invalidatePublicCache } from '../lib/public-cache';
import { badRequest } from '../lib/errors';
import { snapshotVersion } from '../services/versions';
import { transition } from '../services/workflow';

export const correctionRouter = Router();
correctionRouter.use(authenticate);

correctionRouter.get('/', async (_req, res, next) => {
  try {
    const corrections = await prisma.correction.findMany({
      include: {
        story: { select: { id: true, headline: true, publishedUrl: true, status: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(corrections);
  } catch (err) {
    next(err);
  }
});

const correctionInput = z.object({
  severity: z.enum(['TYPO', 'CLARIFICATION', 'MATERIAL']),
  publicNote: z.string().optional(),
  internalNote: z.string().optional(),
  headline: z.string().optional(),
  standfirst: z.string().optional(),
  body: z.string().optional(),
});

/** Rule 8: a material correction is not accepted without a public note. */
correctionRouter.post('/:storyId', requireRole('SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const input = correctionInput.parse(req.body);
    if (input.severity === 'MATERIAL' && !input.publicNote?.trim()) {
      throw badRequest('A material correction needs a note readers can see', 'PUBLIC_NOTE_REQUIRED');
    }

    const story = await prisma.story.update({
      where: { id: req.params.storyId },
      data: { headline: input.headline, standfirst: input.standfirst, body: input.body },
    });
    invalidatePublicCache();

    const version = await snapshotVersion(
      story,
      req.user!.sub,
      `Correction (${input.severity.toLowerCase()}): ${input.publicNote ?? input.internalNote ?? 'no note'}`,
      story.status === 'PUBLISHED',
    );

    const correction = await prisma.correction.create({
      data: {
        storyId: req.params.storyId,
        severity: input.severity,
        publicNote: input.publicNote,
        internalNote: input.internalNote,
        versionNumber: version.versionNumber,
        createdById: req.user!.sub,
      },
    });

    invalidatePublicCache();
    await recordAudit({
      actorId: req.user!.sub,
      action: 'story.correction',
      entityType: 'Story',
      entityId: req.params.storyId,
      metadata: { severity: input.severity, versionNumber: version.versionNumber },
      ip: req.ip,
    });

    res.status(201).json(correction);
  } catch (err) {
    next(err);
  }
});

const unpublishInput = z.object({ reason: z.string().min(10, 'Give a reason of at least ten characters') });

/** Rule 10: Editor-in-Chief only, reason mandatory, written to the audit log. */
correctionRouter.post('/:storyId/unpublish', requireRole('EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const { reason } = unpublishInput.parse(req.body);
    const story = await transition({
      storyId: req.params.storyId,
      to: 'UNPUBLISHED',
      actor: { id: req.user!.sub, role: req.user!.role, sectionId: req.user!.sectionId },
      note: reason,
      ip: req.ip,
    });
    await recordAudit({
      actorId: req.user!.sub,
      action: 'story.unpublish',
      entityType: 'Story',
      entityId: req.params.storyId,
      metadata: { reason },
      ip: req.ip,
    });
    res.json(story);
  } catch (err) {
    next(err);
  }
});
