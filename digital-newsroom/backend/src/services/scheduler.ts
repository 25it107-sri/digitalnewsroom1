import { prisma } from '../lib/prisma';
import { assertPublishable, transition } from './workflow';
import { releaseStaleLocks } from './locks';
import { recordAudit } from '../lib/audit';

let timer: NodeJS.Timeout | null = null;

/**
 * Publishes due stories and sweeps abandoned edit locks. Runs every
 * SCHEDULER_INTERVAL_MS. A schedule that fails validation is marked FAILED
 * with the reason rather than retried forever.
 */
export async function runSchedulerTick(now = new Date()) {
  await releaseStaleLocks();

  const due = await prisma.publishSchedule.findMany({
    where: { state: 'PENDING', publishAt: { lte: now } },
    include: { story: true },
    orderBy: { publishAt: 'asc' },
    take: 50,
  });

  for (const job of due) {
    try {
      await assertPublishable(job.storyId, now);
      const eic = await prisma.user.findFirst({
        where: { role: { name: 'EDITOR_IN_CHIEF' }, isActive: true },
      });
      await transition({
        storyId: job.storyId,
        to: 'PUBLISHED',
        actor: { id: eic?.id ?? job.createdById, role: 'EDITOR_IN_CHIEF', sectionId: null },
        note: 'Published automatically by the scheduler',
      });
      await prisma.publishSchedule.update({
        where: { id: job.id },
        data: { state: 'PUBLISHED', executedAt: new Date() },
      });
      await recordAudit({
        actorId: job.createdById,
        action: 'schedule.published',
        entityType: 'PublishSchedule',
        entityId: job.id,
      });
    } catch (err: any) {
      await prisma.publishSchedule.update({
        where: { id: job.id },
        data: { state: 'FAILED', failureReason: err?.message ?? 'Unknown error', executedAt: new Date() },
      });
      await recordAudit({
        actorId: job.createdById,
        action: 'schedule.failed',
        entityType: 'PublishSchedule',
        entityId: job.id,
        metadata: { reason: err?.message },
      });
    }
  }
  return due.length;
}

export function startScheduler() {
  const interval = Number(process.env.SCHEDULER_INTERVAL_MS || 30000);
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    runSchedulerTick().catch((e) => console.error('[scheduler]', e));
  }, interval);
  console.log(`[scheduler] publishing queue checked every ${interval / 1000}s`);
  return timer;
}

export function stopScheduler() {
  if (timer) clearInterval(timer);
  timer = null;
}
