import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function findStockForReport(params: {
  locationIds: string[] | null;
  locationId?: string;
}) {
  const where: Prisma.StockBalanceWhereInput = params.locationId
    ? { locationId: params.locationId }
    : params.locationIds !== null
      ? { locationId: { in: params.locationIds } }
      : {};

  const balances = await prisma.stockBalance.findMany({
    where,
    take: 10_000,
    include: {
      item: { select: { id: true, sku: true, name: true } },
      location: { select: { id: true, name: true } },
    },
    orderBy: [{ item: { sku: 'asc' } }, { location: { name: 'asc' } }],
  });

  const itemIds = [...new Set(balances.map((b) => b.itemId))];
  const locIds = [...new Set(balances.map((b) => b.locationId))];
  const reorderRules =
    itemIds.length > 0 && locIds.length > 0
      ? await prisma.reorderRule.findMany({
          where: { itemId: { in: itemIds }, locationId: { in: locIds } },
        })
      : [];

  return { balances, reorderRules };
}

export async function findMovementsForReport(params: {
  locationIds: string[] | null;
  locationId?: string;
  from?: string;
  to?: string;
}) {
  const where: Prisma.StockMovementWhereInput = {
    ...(params.locationId
      ? { locationId: params.locationId }
      : params.locationIds !== null
        ? { locationId: { in: params.locationIds } }
        : {}),
    ...(params.from || params.to
      ? {
          createdAt: {
            ...(params.from ? { gte: new Date(params.from) } : {}),
            ...(params.to ? { lte: new Date(params.to) } : {}),
          },
        }
      : {}),
  };

  return prisma.stockMovement.findMany({
    where,
    take: 10_000,
    include: {
      item: { select: { sku: true } },
      location: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}
