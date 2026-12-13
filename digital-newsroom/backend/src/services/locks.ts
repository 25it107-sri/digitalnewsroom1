import { prisma } from '../lib/prisma';
import { conflict } from '../lib/errors';

const TIMEOUT_MS = () => Number(process.env.LOCK_TIMEOUT_MINUTES || 10) * 60_000;

/** Drops locks that have gone quiet past the timeout. */
export async function releaseStaleLocks() {
  const { count } = await prisma.storyLock.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return count;
}

export async function getLock(storyId: string) {
  await releaseStaleLocks();
  return prisma.storyLock.findUnique({ where: { storyId }, include: { heldBy: true } });
}

/** One editor at a time. A second claim from the same person just renews. */
export async function acquireLock(storyId: string, userId: string) {
  await releaseStaleLocks();
  const existing = await prisma.storyLock.findUnique({ where: { storyId }, include: { heldBy: true } });

  if (existing && existing.heldById !== userId) {
    throw conflict(`Being edited by ${existing.heldBy.fullName}`, 'STORY_LOCKED');
  }

  const expiresAt = new Date(Date.now() + TIMEOUT_MS());
  if (existing) {
    return prisma.storyLock.update({
      where: { storyId },
      data: { lastActivityAt: new Date(), expiresAt },
      include: { heldBy: true },
    });
  }
  return prisma.storyLock.create({
    data: { storyId, heldById: userId, expiresAt },
    include: { heldBy: true },
  });
}

export async function heartbeat(storyId: string, userId: string) {
  await releaseStaleLocks();
  const existing = await prisma.storyLock.findUnique({ where: { storyId } });
  if (!existing) return null;
  if (existing.heldById !== userId) throw conflict('Someone else holds this lock');

  const expiresAt = new Date(Date.now() + TIMEOUT_MS());
  const { count } = await prisma.storyLock.updateMany({
    where: { storyId, heldById: userId },
    data: { lastActivityAt: new Date(), expiresAt },
  });
  if (!count) return null;
  return prisma.storyLock.findUnique({ where: { storyId } });
}

export async function releaseLock(storyId: string, userId: string, force = false) {
  const existing = await prisma.storyLock.findUnique({ where: { storyId } });
  if (!existing) return;
  if (!force && existing.heldById !== userId) throw conflict('Someone else holds this lock');
  await prisma.storyLock.delete({ where: { storyId } });
}

/** Throws unless the caller holds the lock. Used before every content write. */
export async function assertHoldsLock(storyId: string, userId: string) {
  const lock = await getLock(storyId);
  if (lock && lock.heldById !== userId) {
    throw conflict(`Being edited by ${lock.heldBy.fullName}`, 'STORY_LOCKED');
  }
  await acquireLock(storyId, userId);
}
