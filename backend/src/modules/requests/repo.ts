import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export const REQUEST_INCLUDE = {
  requestedBy: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
} as const;

export async function listRequests(params: {
  where: Prisma.RequestWhereInput;
  skip: number;
  limit: number;
}) {
  const [rows, total] = await prisma.$transaction([
    prisma.request.findMany({
      where: params.where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
      include: REQUEST_INCLUDE,
    }),
    prisma.request.count({ where: params.where }),
  ]);

  return { rows, total };
}

export async function findRequestById(id: string) {
  return prisma.request.findUnique({
    where: { id },
    include: REQUEST_INCLUDE,
  });
}

export async function findHeldDamageMovements(
  tx: Prisma.TransactionClient,
  requestId: string,
) {
  const movements = await tx.stockMovement.findMany({
    where: {
      referenceType: 'REQUEST',
      referenceId: requestId,
    },
    orderBy: { createdAt: 'asc' },
  });

  // Net held damaged quantity per binId: DAMAGE (-qty onHand) adds hold; positive ADJUSTMENT/WRITE_OFF clears it.
  const heldByBin = new Map<string | null, number>();
  for (const m of movements) {
    if (m.type === 'DAMAGE') {
      heldByBin.set(m.binId, (heldByBin.get(m.binId) ?? 0) + Math.abs(Number(m.qty)));
    } else if (m.type === 'WRITE_OFF' || m.type === 'ADJUSTMENT') {
      heldByBin.set(m.binId, (heldByBin.get(m.binId) ?? 0) - Math.abs(Number(m.qty)));
    }
  }

  return [...heldByBin.entries()]
    .filter(([, qty]) => qty > 0)
    .map(([binId, qty]) => ({ binId, qty }));
}
