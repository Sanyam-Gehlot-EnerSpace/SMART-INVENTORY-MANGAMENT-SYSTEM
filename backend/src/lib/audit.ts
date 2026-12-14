import type { Prisma, PrismaClient } from '@prisma/client';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface AuditEntryInput {
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  old?: unknown;
  new?: unknown;
  device?: string | null;
  ip?: string | null;
}

export async function writeAuditLog(db: DbClient, entry: AuditEntryInput): Promise<void> {
  await db.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      old: entry.old !== undefined ? (entry.old as Prisma.InputJsonValue) : undefined,
      new: entry.new !== undefined ? (entry.new as Prisma.InputJsonValue) : undefined,
      device: entry.device ?? null,
      ip: entry.ip ?? null,
    },
  });
}
