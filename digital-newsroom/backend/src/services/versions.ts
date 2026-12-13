import type { Prisma, Story } from '@prisma/client';
import { prisma } from '../lib/prisma';

/**
 * Snapshots the story as a new numbered version. Published snapshots are
 * flagged so they are never overwritten when the story is corrected later.
 */
export async function snapshotVersion(
  story: Story,
  modifiedById: string,
  changeSummary?: string,
  isPublished = false,
  tx: Prisma.TransactionClient = prisma,
) {
  const last = await tx.storyVersion.findFirst({
    where: { storyId: story.id },
    orderBy: { versionNumber: 'desc' },
    select: { versionNumber: true },
  });
  const versionNumber = (last?.versionNumber ?? 0) + 1;

  const version = await tx.storyVersion.create({
    data: {
      storyId: story.id,
      versionNumber,
      headline: story.headline,
      standfirst: story.standfirst,
      body: story.body,
      changeSummary: changeSummary ?? null,
      isPublished,
      modifiedById,
    },
  });

  await tx.story.update({ where: { id: story.id }, data: { version: versionNumber } });
  return version;
}

export { diffWords } from './diff';
