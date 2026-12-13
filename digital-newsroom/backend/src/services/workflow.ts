import { LegalDecision, Prisma, RoleName, StoryStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { recordAudit } from '../lib/audit';
import { snapshotVersion } from './versions';
import {
  canTransition,
  embargoBlocks,
  isSelfApproval,
  label,
  rightsExpired,
  roleCanReach,
} from './state-machine';
import { slugify, uniqueSlug } from '../lib/slug';
import { invalidatePublicCache } from '../lib/public-cache';

export { canTransition, label } from './state-machine';

export type Actor = { id: string; role: RoleName; sectionId: string | null };

/**
 * The editorial pipeline. Every transition below is checked on the server;
 * the UI only ever hides buttons it already knows will be refused.
 *
 *   DRAFT -> IN_SUB_EDIT -> IN_SECTION_REVIEW -> [IN_LEGAL_REVIEW]
 *         -> AWAITING_FINAL_APPROVAL -> APPROVED -> SCHEDULED | PUBLISHED
 */
export async function loadStory(storyId: string) {
  const story = await prisma.story.findUnique({
    where: { id: storyId },
    include: {
      legalReviews: { orderBy: { createdAt: 'desc' } },
      featuredImage: { include: { usageRight: true } },
      section: true,
      author: true,
    },
  });
  if (!story) throw notFound('That story no longer exists');
  return story;
}

/** Rule 4: a legally sensitive story cannot move past legal without clearance. */
export async function hasLegalClearance(storyId: string) {
  const latest = await prisma.legalReview.findFirst({
    where: { storyId },
    orderBy: { createdAt: 'desc' },
  });
  return latest?.decision === LegalDecision.CLEARED;
}

export interface TransitionInput {
  storyId: string;
  to: StoryStatus;
  actor: Actor;
  note?: string;
  ip?: string | null;
}

/**
 * Single entry point for every status change. Guards, audit trail and the
 * workflow history are applied in one transaction so a rejected move leaves
 * no trace of a half-applied state.
 */
export async function transition({ storyId, to, actor, note, ip }: TransitionInput) {
  const story = await loadStory(storyId);
  const from = story.status;

  if (from === to) throw badRequest(`This story is already ${label(to)}`);
  if (!canTransition(from, to)) {
    throw badRequest(`A story in ${label(from)} cannot move to ${label(to)}`);
  }
  if (!roleCanReach(actor.role, to)) {
    throw forbidden(`Your role cannot move a story to ${label(to)}`);
  }

  // Rule 1: a reporter never signs off their own copy.
  if (isSelfApproval(story.authorId, actor.id, to, actor.role)) {
    throw forbidden('You cannot approve or publish a story you wrote');
  }

  // Rule 7: reopening a killed story is the Editor-in-Chief's call alone.
  if (from === 'KILLED' && actor.role !== 'EDITOR_IN_CHIEF') {
    throw forbidden('Only the Editor-in-Chief can reopen a killed story');
  }

  // Rule 4 again, at the gate that matters.
  if (story.legallySensitive && ['APPROVED', 'PUBLISHED', 'SCHEDULED'].includes(to)) {
    if (!(await hasLegalClearance(storyId))) {
      throw conflict('This story is flagged legally sensitive and has no legal clearance', 'LEGAL_REQUIRED');
    }
  }

  if (to === 'PUBLISHED') await assertPublishable(storyId, new Date());

  const data: Prisma.StoryUpdateInput = { status: to };
  if (to === 'PUBLISHED') {
    data.publishedAt = story.publishedAt ?? new Date();
    data.unpublishedAt = null;
    // Rule 6: the public URL is minted once and then frozen.
    if (!story.publishedUrl) {
      const base = process.env.PUBLIC_SITE_URL || process.env.RENDER_EXTERNAL_URL || 'https://example-news.test';
      data.publishedUrl = `${base}/${story.section.slug}/${story.slug}`;
    }
  }
  if (to === 'UNPUBLISHED') data.unpublishedAt = new Date();

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.story.update({ where: { id: storyId }, data });

    await tx.workflowState.create({
      data: { storyId, fromStatus: from, toStatus: to, note: note ?? null, actorId: actor.id },
    });

    if (to === 'IN_LEGAL_REVIEW') {
      const open = await tx.legalReview.findFirst({ where: { storyId, decision: 'PENDING' } });
      if (!open) await tx.legalReview.create({ data: { storyId, note: note ?? null } });
    }

    if (from === 'DRAFT' && to === 'IN_SUB_EDIT' && actor.id === story.authorId) {
      await tx.storyLock.deleteMany({ where: { storyId, heldById: actor.id } });
    }

    if (to === 'PUBLISHED') {
      await snapshotVersion(result, actor.id, note ?? 'Published edition', true, tx);
      // Rule 11: fast-tracked breaking news gets a review task straight away.
      if (result.isBreaking) {
        await tx.reviewTask.create({
          data: {
            storyId,
            kind: 'POST_PUBLICATION_REVIEW',
            description: 'Review the fast-tracked breaking story for accuracy, sourcing and legal exposure.',
            dueAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
          },
        });
      }
    }

    if (story.assignmentId) {
      const assignmentStatus =
        to === 'IN_SUB_EDIT' ? 'SUBMITTED' : to === 'PUBLISHED' ? 'COMPLETED' : null;
      if (assignmentStatus) {
        await tx.assignment.update({
          where: { id: story.assignmentId },
          data: { status: assignmentStatus },
        });
      }
    }

    return result;
  });

  invalidatePublicCache();
  await recordAudit({
    actorId: actor.id,
    action: `story.${to.toLowerCase()}`,
    entityType: 'Story',
    entityId: storyId,
    metadata: { from, to, note },
    ip,
  });

  await notifyStage(updated.id, to, story.authorId, story.sectionId);
  return updated;
}

/**
 * Rules 4, 5 and 9 gathered in one place, so the scheduler and the
 * publish button answer to exactly the same checks.
 */
export async function assertPublishable(storyId: string, at: Date) {
  const story = await loadStory(storyId);

  if (story.status === 'KILLED') throw conflict('Killed stories cannot be published');
  const readyStates: StoryStatus[] = ['APPROVED', 'SCHEDULED', 'UNPUBLISHED'];
  if (!readyStates.includes(story.status)) {
    throw conflict('This story has not completed editorial approval');
  }
  if (story.legallySensitive && !(await hasLegalClearance(storyId))) {
    throw conflict('Legal clearance is missing', 'LEGAL_REQUIRED');
  }
  // Rule 5: an embargo is a promise, not a suggestion.
  if (story.embargoUntil && embargoBlocks(story.embargoUntil, at)) {
    throw conflict(`Embargoed until ${story.embargoUntil.toISOString()}`, 'EMBARGOED');
  }
  // Rule 9: expired picture rights block publication.
  const right = story.featuredImage?.usageRight;
  if (rightsExpired(right?.expiresAt, at)) {
    throw conflict('The featured image licence has expired', 'MEDIA_RIGHTS_EXPIRED');
  }
  return story;
}

/** Rule 9 at the point of insertion, so expired assets never enter a draft. */
export async function assertMediaUsable(mediaAssetId: string) {
  const asset = await prisma.mediaAsset.findUnique({
    where: { id: mediaAssetId },
    include: { usageRight: true },
  });
  if (!asset) throw notFound('That image is not in the media library');
  const expiresAt = asset.usageRight?.expiresAt;
  if (expiresAt && rightsExpired(expiresAt, new Date())) {
    throw conflict(
      `Rights for "${asset.filename}" expired on ${expiresAt.toDateString()}`,
      'MEDIA_RIGHTS_EXPIRED',
    );
  }
  return asset;
}

/** Breaking news: one call collapses sub-edit and section review. */
export async function fastTrack(storyId: string, actor: Actor, note?: string, ip?: string | null) {
  if (!['SECTION_EDITOR', 'EDITOR_IN_CHIEF'].includes(actor.role)) {
    throw forbidden('Only a Section Editor or the Editor-in-Chief can fast-track a story');
  }
  const story = await loadStory(storyId);
  if (!story.isBreaking) throw badRequest('Mark the story as breaking news before fast-tracking it');
  if (story.authorId === actor.id && actor.role !== 'EDITOR_IN_CHIEF') {
    throw forbidden('You cannot fast-track a story you wrote');
  }

  const route: StoryStatus[] = ['IN_SUB_EDIT', 'IN_SECTION_REVIEW'];
  if (story.legallySensitive) route.push('IN_LEGAL_REVIEW');
  route.push('AWAITING_FINAL_APPROVAL', 'APPROVED');

  let current = story.status;
  for (const next of route) {
    if (current === next) continue;
    if (!canTransition(current, next)) continue;
    await prisma.$transaction(async (tx) => {
      await tx.story.update({ where: { id: storyId }, data: { status: next } });
      await tx.workflowState.create({
        data: {
          storyId,
          fromStatus: current,
          toStatus: next,
          note: note ?? 'Breaking-news fast track',
          actorId: actor.id,
        },
      });
      if (next === 'IN_LEGAL_REVIEW') {
        const open = await tx.legalReview.findFirst({ where: { storyId, decision: 'PENDING' } });
        if (!open) await tx.legalReview.create({ data: { storyId, note: 'Breaking-news legal check' } });
      }
    });
    current = next;
    // Legal still has to answer, even on a fast track.
    if (next === 'IN_LEGAL_REVIEW' && !(await hasLegalClearance(storyId))) break;
  }

  await recordAudit({
    actorId: actor.id,
    action: 'story.fast_track',
    entityType: 'Story',
    entityId: storyId,
    metadata: { reachedStatus: current },
    ip,
  });

  return prisma.story.findUnique({ where: { id: storyId } });
}

export async function createStorySlug(headline: string) {
  return uniqueSlug(slugify(headline), async (s) => !!(await prisma.story.findUnique({ where: { slug: s } })));
}

/** Queue notifications for whoever the story now waits on. */
async function notifyStage(storyId: string, to: StoryStatus, authorId: string, sectionId: string) {
  const targetsByStatus: Record<StoryStatus, RoleName[]> = {
    DRAFT: ['REPORTER'],
    IN_SUB_EDIT: ['SUB_EDITOR'],
    IN_SECTION_REVIEW: ['SECTION_EDITOR'],
    IN_LEGAL_REVIEW: ['LEGAL_REVIEWER'],
    AWAITING_FINAL_APPROVAL: ['EDITOR_IN_CHIEF'],
    APPROVED: ['SECTION_EDITOR'],
    SCHEDULED: ['SECTION_EDITOR'],
    PUBLISHED: ['SECTION_EDITOR', 'EDITOR_IN_CHIEF'],
    UNPUBLISHED: ['EDITOR_IN_CHIEF'],
    KILLED: ['SECTION_EDITOR'],
  };
  const targets = targetsByStatus[to];

  const story = await prisma.story.findUnique({ where: { id: storyId }, select: { headline: true } });
  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { name: { in: targets } },
      OR: [{ sectionId }, { sectionId: null }],
    },
    select: { id: true },
  });

  const ids = new Set(recipients.map((r) => r.id));
  if (to === 'DRAFT') ids.add(authorId);

  if (!ids.size) return;
  await prisma.notification.createMany({
    data: [...ids].map((userId) => ({
      userId,
      title: `${story?.headline ?? 'A story'} is now ${label(to)}`,
      link: `/stories/${storyId}`,
    })),
  });
}
