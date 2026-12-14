import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export const TRANSFER_INCLUDE = {
  lines: {
    include: {
      item: { select: { name: true } },
    },
    orderBy: { itemId: 'asc' },
  },
  createdBy: { select: { id: true, name: true } },
} as const;

export async function listTransfers(params: {
  where: Prisma.TransferWhereInput;
  skip: number;
  limit: number;
}) {
  const [rows, total] = await prisma.$transaction([
    prisma.transfer.findMany({
      where: params.where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
      include: TRANSFER_INCLUDE,
    }),
    prisma.transfer.count({ where: params.where }),
  ]);

  return { rows, total };
}

export async function findTransferById(id: string) {
  return prisma.transfer.findUnique({
    where: { id },
    include: TRANSFER_INCLUDE,
  });
}

export async function nextTransferNumber(tx: Prisma.TransactionClient): Promise<string> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('transfer_number_seq'))`;
  const year = new Date().getUTCFullYear();
  const prefix = `TRF-${year}-`;
  const latest = await tx.transfer.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: 'desc' },
    select: { number: true },
  });

  let nextSeq = 1;
  if (latest) {
    const suffix = Number(latest.number.slice(prefix.length));
    if (Number.isFinite(suffix) && suffix >= 1) {
      nextSeq = suffix + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}
