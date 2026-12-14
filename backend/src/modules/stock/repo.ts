import type { MovementType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function listStockBalances(params: {
  where: Prisma.StockBalanceWhereInput;
  skip?: number;
  take?: number;
}) {
  const [rows, total] = await prisma.$transaction([
    prisma.stockBalance.findMany({
      where: params.where,
      skip: params.skip,
      take: params.take,
      include: {
        item: {
          select: {
            id: true,
            name: true,
            sku: true,
            imageUrl: true,
            unit: { select: { symbol: true } },
          },
        },
        location: { select: { id: true, name: true } },
        bin: { select: { id: true, code: true } },
      },
      orderBy: [{ item: { sku: 'asc' } }, { location: { name: 'asc' } }],
    }),
    prisma.stockBalance.count({ where: params.where }),
  ]);

  return { rows, total };
}

export async function findReorderRulesAndInTransit(params: {
  itemIds: string[];
  locationIds: string[];
}) {
  if (params.itemIds.length === 0 || params.locationIds.length === 0) {
    return { reorderRules: [], inTransitLines: [] };
  }

  const [reorderRules, inTransitLines] = await prisma.$transaction([
    prisma.reorderRule.findMany({
      where: {
        itemId: { in: params.itemIds },
        locationId: { in: params.locationIds },
      },
    }),
    prisma.transferLine.findMany({
      where: {
        itemId: { in: params.itemIds },
        transfer: {
          status: 'IN_TRANSIT',
          toLocationId: { in: params.locationIds },
        },
      },
      include: {
        transfer: { select: { toLocationId: true } },
      },
    }),
  ]);

  return { reorderRules, inTransitLines };
}

export async function listMovements(params: {
  where: Prisma.StockMovementWhereInput;
  skip: number;
  limit: number;
}) {
  const [rows, total] = await prisma.$transaction([
    prisma.stockMovement.findMany({
      where: params.where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        item: { select: { name: true } },
        user: { select: { name: true } },
      },
    }),
    prisma.stockMovement.count({ where: params.where }),
  ]);

  return { rows, total };
}

export async function findMovementById(id: string) {
  return prisma.stockMovement.findUnique({
    where: { id },
    include: {
      item: { select: { name: true } },
      user: { select: { name: true } },
    },
  });
}

export async function findReversalOfMovement(
  tx: Prisma.TransactionClient,
  movementId: string,
) {
  return tx.stockMovement.findFirst({
    where: { reversalOfId: movementId },
    select: { id: true },
  });
}

export async function findExistingOpeningMovement(
  tx: Prisma.TransactionClient,
  params: { itemId: string; locationId: string; binId: string | null },
) {
  return tx.stockMovement.findFirst({
    where: {
      itemId: params.itemId,
      locationId: params.locationId,
      binId: params.binId,
      type: 'OPENING' as MovementType,
    },
    select: { id: true },
  });
}
