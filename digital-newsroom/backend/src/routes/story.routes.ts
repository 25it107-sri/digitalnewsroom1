import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, requireRole } from '../middleware/auth';
import { recordAudit } from '../lib/audit';
import { invalidatePublicCache } from '../lib/public-cache';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { acquireLock, assertHoldsLock, getLock, heartbeat, releaseLock } from '../services/locks';
import { diffWords, snapshotVersion } from '../services/versions';
import {
  Actor,
  assertMediaUsable,
  createStorySlug,
  fastTrack,
  transition,
} from '../services/workflow';

export const storyRouter = Router();
storyRouter.use(authenticate);

const actorOf = (req: any): Actor => ({
  id: req.user.sub,
  role: req.user.role,
  sectionId: req.user.sectionId,
});

const storyInclude = {
  author: { select: { id: true, fullName: true, byline: true } },
  section: true,
  assignment: { select: { id: true, title: true, deadline: true } },
  featuredImage: { include: { usageRight: true } },
  tags: true,
  lock: { include: { heldBy: { select: { id: true, fullName: true } } } },
  legalReviews: { orderBy: { createdAt: 'desc' as const }, take: 1 },
  _count: { select: { comments: true, versions: true, corrections: true } },
};

/** Queue filters. `queue` maps a role's inbox to the right status. */
storyRouter.get('/', async (req, res, next) => {
  try {
    const { status, queue, sectionId, breaking, search, authorId } = req.query as Record<string, string>;
    const where: any = {};

    if (status) where.status = { in: status.split(',') };
    if (sectionId) where.sectionId = sectionId;
    if (authorId) where.authorId = authorId;
    if (breaking === 'true') where.isBreaking = true;
    if (search) {
      where.OR = [
        { headline: { contains: search, mode: 'insensitive' } },
        { standfirst: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (queue) {
      const map: Record<string, any> = {
        mine: { authorId: req.user!.sub },
        subedit: { status: 'IN_SUB_EDIT' },
        section: { status: 'IN_SECTION_REVIEW' },
        legal: { status: 'IN_LEGAL_REVIEW', legallySensitive: true },
        final: { status: 'AWAITING_FINAL_APPROVAL' },
        scheduled: { status: 'SCHEDULED' },
        published: { status: 'PUBLISHED' },
      };
      Object.assign(where, map[queue] ?? {});
    }

    const stories = await prisma.story.findMany({
      where,
      include: storyInclude,
      orderBy: [{ isBreaking: 'desc' }, { updatedAt: 'desc' }],
      take: 200,
    });
    res.json(stories);
  } catch (err) {
    next(err);
  }
});

storyRouter.get('/:id', async (req, res, next) => {
  try {
    const story = await prisma.story.findUnique({
      where: { id: req.params.id },
      include: {
        ...storyInclude,
        comments: { include: { author: { select: { id: true, fullName: true } } }, orderBy: { createdAt: 'desc' } },
        approvals: { include: { actor: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } },
        workflowStates: { include: { actor: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' } },
        corrections: { orderBy: { createdAt: 'desc' } },
        schedules: { orderBy: { publishAt: 'desc' } },
        media: { include: { usageRight: true } },
      },
    });
    if (!story) throw notFound('That story no longer exists');
    res.json(story);
  } catch (err) {
    next(err);
  }
});

const storyInput = z.object({
  headline: z.string().min(4, 'Headlines need at least four characters'),
  standfirst: z.string().optional(),
  body: z.string().optional(),
  sectionId: z.string().uuid(),
  assignmentId: z.string().uuid().nullable().optional(),
  isBreaking: z.boolean().optional(),
  legallySensitive: z.boolean().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  embargoUntil: z.coerce.date().nullable().optional(),
  featuredImageId: z.string().uuid().nullable().optional(),
  imageCaption: z.string().optional(),
  imageCredit: z.string().optional(),
  tags: z.array(z.string()).optional(),
  changeSummary: z.string().optional(),
});

storyRouter.post('/', requireRole('REPORTER', 'SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const input = storyInput.parse(req.body);
    if (input.featuredImageId) await assertMediaUsable(input.featuredImageId);

    const story = await prisma.story.create({
      data: {
        headline: input.headline,
        standfirst: input.standfirst,
        body: input.body ?? '',
        slug: await createStorySlug(input.headline),
        sectionId: input.sectionId,
        assignmentId: input.assignmentId ?? null,
        authorId: req.user!.sub,
        isBreaking: input.isBreaking ?? false,
        legallySensitive: input.legallySensitive ?? false,
        priority: input.priority ?? 'NORMAL',
        embargoUntil: input.embargoUntil ?? null,
        featuredImageId: input.featuredImageId ?? null,
        imageCaption: input.imageCaption,
        imageCredit: input.imageCredit,
        tags: input.tags?.length
          ? {
              connectOrCreate: input.tags.map((name) => ({
                where: { name },
                create: { name, slug: name.toLowerCase().replace(/\s+/g, '-') },
              })),
            }
          : undefined,
      },
    });

    invalidatePublicCache();
    await snapshotVersion(story, req.user!.sub, 'Story created');
    if (input.assignmentId) {
      await prisma.assignment.update({ where: { id: input.assignmentId }, data: { status: 'IN_PROGRESS' } });
    }
    await recordAudit({ actorId: req.user!.sub, action: 'story.create', entityType: 'Story', entityId: story.id });
    res.status(201).json(story);
  } catch (err) {
    next(err);
  }
});

/**
 * Autosave target. The client calls this every 15 seconds; `silent=true`
 * renews the lock without writing a version for every keystroke batch.
 */
storyRouter.patch('/:id', async (req, res, next) => {
  try {
    const input = storyInput.partial().parse(req.body);
    const silent = req.query.silent === 'true';
    const story = await prisma.story.findUnique({ where: { id: req.params.id } });
    if (!story) throw notFound('That story no longer exists');

    const role = req.user!.role;
    const isAuthor = story.authorId === req.user!.sub;
    const editableBy: Record<string, string[]> = {
      DRAFT: isAuthor ? ['REPORTER', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'] : ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
      IN_SUB_EDIT: ['SUB_EDITOR', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
      IN_SECTION_REVIEW: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
      IN_LEGAL_REVIEW: ['EDITOR_IN_CHIEF'],
      AWAITING_FINAL_APPROVAL: ['EDITOR_IN_CHIEF'],
      APPROVED: ['EDITOR_IN_CHIEF'],
      SCHEDULED: ['EDITOR_IN_CHIEF'],
      PUBLISHED: ['EDITOR_IN_CHIEF', 'SECTION_EDITOR'],
      UNPUBLISHED: ['EDITOR_IN_CHIEF', 'SECTION_EDITOR'],
      KILLED: [],
    };
    if (!editableBy[story.status]?.includes(role)) {
      throw forbidden(`This story is ${story.status.toLowerCase().replace(/_/g, ' ')} and is read-only for you`);
    }

    await assertHoldsLock(story.id, req.user!.sub);
    if (input.featuredImageId) await assertMediaUsable(input.featuredImageId);

    const updated = await prisma.story.update({
      where: { id: story.id },
      data: {
        headline: input.headline,
        standfirst: input.standfirst,
        body: input.body,
        sectionId: input.sectionId,
        isBreaking: input.isBreaking,
        legallySensitive: input.legallySensitive,
        priority: input.priority,
        embargoUntil: input.embargoUntil,
        featuredImageId: input.featuredImageId,
        imageCaption: input.imageCaption,
        imageCredit: input.imageCredit,
        tags: input.tags
          ? {
              set: [],
              connectOrCreate: input.tags.map((name) => ({
                where: { name },
                create: { name, slug: name.toLowerCase().replace(/\s+/g, '-') },
              })),
            }
          : undefined,
      },
    });

    invalidatePublicCache();
    const contentChanged =
      input.headline !== undefined || input.body !== undefined || input.standfirst !== undefined;
    if (!silent && contentChanged) {
      await snapshotVersion(updated, req.user!.sub, input.changeSummary ?? 'Edited');
      await recordAudit({ actorId: req.user!.sub, action: 'story.edit', entityType: 'Story', entityId: story.id });
    }

    res.json({ ...updated, savedAt: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------ Edit locks ------------------------------ */

storyRouter.get('/:id/lock', async (req, res, next) => {
  try {
    const lock = await getLock(req.params.id);
    res.json(
      lock
        ? { heldBy: lock.heldBy.fullName, heldById: lock.heldById, expiresAt: lock.expiresAt, mine: lock.heldById === req.user!.sub }
        : null,
    );
  } catch (err) {
    next(err);
  }
});

storyRouter.post('/:id/lock', async (req, res, next) => {
  try {
    const lock = await acquireLock(req.params.id, req.user!.sub);
    res.json({ heldBy: lock.heldBy.fullName, expiresAt: lock.expiresAt, mine: true });
  } catch (err) {
    next(err);
  }
});

storyRouter.post('/:id/lock/heartbeat', async (req, res, next) => {
  try {
    const lock = await heartbeat(req.params.id, req.user!.sub);
    res.json({ expiresAt: lock?.expiresAt ?? null });
  } catch (err) {
    next(err);
  }
});

storyRouter.delete('/:id/lock', async (req, res, next) => {
  try {
    const force = req.query.force === 'true' && ['SECTION_EDITOR', 'EDITOR_IN_CHIEF', 'ADMINISTRATOR'].includes(req.user!.role);
    await releaseLock(req.params.id, req.user!.sub, force);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/* ----------------------------- Version history --------------------------- */

storyRouter.get('/:id/versions', async (req, res, next) => {
  try {
    const versions = await prisma.storyVersion.findMany({
      where: { storyId: req.params.id },
      include: { modifiedBy: { select: { fullName: true } } },
      orderBy: { versionNumber: 'desc' },
    });
    res.json(versions);
  } catch (err) {
    next(err);
  }
});

storyRouter.get('/:id/versions/compare', async (req, res, next) => {
  try {
    const from = Number(req.query.from);
    const to = Number(req.query.to);
    if (!from || !to) throw badRequest('Pick two versions to compare');

    const [a, b] = await Promise.all([
      prisma.storyVersion.findUnique({ where: { storyId_versionNumber: { storyId: req.params.id, versionNumber: from } } }),
      prisma.storyVersion.findUnique({ where: { storyId_versionNumber: { storyId: req.params.id, versionNumber: to } } }),
    ]);
    if (!a || !b) throw notFound('One of those versions is missing');

    res.json({
      from: { versionNumber: a.versionNumber, headline: a.headline, createdAt: a.createdAt },
      to: { versionNumber: b.versionNumber, headline: b.headline, createdAt: b.createdAt },
      headlineDiff: diffWords(a.headline, b.headline),
      bodyDiff: diffWords(a.body, b.body),
    });
  } catch (err) {
    next(err);
  }
});

/** Restoring writes a new version; the old one stays on the record. */
storyRouter.post('/:id/versions/:number/restore', async (req, res, next) => {
  try {
    const version = await prisma.storyVersion.findUnique({
      where: { storyId_versionNumber: { storyId: req.params.id, versionNumber: Number(req.params.number) } },
    });
    if (!version) throw notFound('That version is missing');
    await assertHoldsLock(req.params.id, req.user!.sub);

    const story = await prisma.story.update({
      where: { id: req.params.id },
      data: { headline: version.headline, standfirst: version.standfirst, body: version.body },
    });
    invalidatePublicCache();
    await snapshotVersion(story, req.user!.sub, `Restored version ${version.versionNumber}`);
    await recordAudit({
      actorId: req.user!.sub,
      action: 'story.version_restore',
      entityType: 'Story',
      entityId: story.id,
      metadata: { restored: version.versionNumber },
    });
    res.json(story);
  } catch (err) {
    next(err);
  }
});

/* -------------------------------- Comments ------------------------------- */

storyRouter.post('/:id/comments', async (req, res, next) => {
  try {
    const { body, stage } = z.object({ body: z.string().min(1, 'Write a comment first'), stage: z.string().optional() }).parse(req.body);
    const comment = await prisma.comment.create({
      data: { storyId: req.params.id, authorId: req.user!.sub, body, stage },
      include: { author: { select: { fullName: true } } },
    });
    const story = await prisma.story.findUnique({ where: { id: req.params.id }, select: { authorId: true, headline: true } });
    if (story && story.authorId !== req.user!.sub) {
      await prisma.notification.create({
        data: { userId: story.authorId, title: `New comment on "${story.headline}"`, link: `/stories/${req.params.id}` },
      });
    }
    res.status(201).json(comment);
  } catch (err) {
    next(err);
  }
});

storyRouter.patch('/:id/comments/:commentId', async (req, res, next) => {
  try {
    const comment = await prisma.comment.update({
      where: { id: req.params.commentId },
      data: { resolved: !!req.body.resolved },
    });
    res.json(comment);
  } catch (err) {
    next(err);
  }
});

/* ------------------------------- Workflow -------------------------------- */

const transitionInput = z.object({
  to: z.enum([
    'DRAFT',
    'IN_SUB_EDIT',
    'IN_SECTION_REVIEW',
    'IN_LEGAL_REVIEW',
    'AWAITING_FINAL_APPROVAL',
    'APPROVED',
    'SCHEDULED',
    'PUBLISHED',
    'UNPUBLISHED',
    'KILLED',
  ]),
  note: z.string().optional(),
});

storyRouter.post('/:id/transition', async (req, res, next) => {
  try {
    const { to, note } = transitionInput.parse(req.body);
    const story = await transition({ storyId: req.params.id, to, actor: actorOf(req), note, ip: req.ip });

    const decision =
      to === 'KILLED' ? 'KILLED' : ['DRAFT', 'IN_SUB_EDIT'].includes(to) ? 'RETURNED' : to === 'DRAFT' ? 'REOPENED' : 'APPROVED';
    await prisma.approval.create({
      data: { storyId: req.params.id, stage: to, decision: decision as any, note, actorId: req.user!.sub },
    });

    res.json(story);
  } catch (err) {
    next(err);
  }
});

storyRouter.post('/:id/fast-track', async (req, res, next) => {
  try {
    const story = await fastTrack(req.params.id, actorOf(req), req.body?.note, req.ip);
    res.json(story);
  } catch (err) {
    next(err);
  }
});

storyRouter.post('/:id/breaking', requireRole('REPORTER', 'SECTION_EDITOR', 'EDITOR_IN_CHIEF'), async (req, res, next) => {
  try {
    const isBreaking = !!req.body.isBreaking;
    const story = await prisma.story.update({
      where: { id: req.params.id },
      data: { isBreaking, priority: isBreaking ? 'URGENT' : 'NORMAL' },
    });
    invalidatePublicCache();
    await recordAudit({
      actorId: req.user!.sub,
      action: isBreaking ? 'story.mark_breaking' : 'story.unmark_breaking',
      entityType: 'Story',
      entityId: story.id,
    });
    res.json(story);
  } catch (err) {
    next(err);
  }
});

storyRouter.get('/:id/review-tasks', async (req, res, next) => {
  try {
    res.json(await prisma.reviewTask.findMany({ where: { storyId: req.params.id }, orderBy: { createdAt: 'desc' } }));
  } catch (err) {
    next(err);
  }
});
