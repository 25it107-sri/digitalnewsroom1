import { prisma } from './prisma';

/**
 * Every editorial action is recorded. Audit writes never throw into the
 * request path - a failed log must not roll back a legitimate action.
 */
export async function recordAudit(params: {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        metadata: (params.metadata ?? {}) as any,
        ip: params.ip ?? null,
      },
    });
  } catch (err) {
    console.error('[audit] failed to record', params.action, err);
  }
}
