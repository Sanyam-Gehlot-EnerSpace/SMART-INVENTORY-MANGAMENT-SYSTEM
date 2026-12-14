import { prisma } from '../../lib/db.js';

export async function getDashboardData(params: {
  locationId?: string;
  sinceDate: Date;
}) {
  const balanceWhere = params.locationId ? { locationId: params.locationId } : {};

  const [
    balances,
    reorderRules,
    inTransitLines,
    activeSkuCount,
    pendingRequests,
    pendingTransfers,
    recentMovements,
  ] = await prisma.$transaction([
    prisma.stockBalance.findMany({
      where: balanceWhere,
      include: {
        item: {
          select: {
            id: true,
            name: true,
            sku: true,
            imageUrl: true,
            costPrice: true,
            archived: true,
            unit: { select: { symbol: true } },
          },
        },
        location: { select: { id: true, name: true } },
        bin: { select: { id: true, code: true } },
      },
    }),
    prisma.reorderRule.findMany({
      where: params.locationId ? { locationId: params.locationId } : {},
    }),
    prisma.transferLine.findMany({
      where: {
        transfer: {
          status: 'IN_TRANSIT',
          ...(params.locationId ? { toLocationId: params.locationId } : {}),
        },
      },
      include: {
        transfer: { select: { toLocationId: true } },
      },
    }),
    prisma.item.count({ where: { archived: false } }),
    prisma.request.count({
      where: {
        status: 'PENDING',
        ...(params.locationId ? { locationId: params.locationId } : {}),
      },
    }),
    prisma.transfer.count({
      where: {
        status: 'PENDING_APPROVAL',
        ...(params.locationId
          ? {
              OR: [
                { fromLocationId: params.locationId },
                { toLocationId: params.locationId },
              ],
            }
          : {}),
      },
    }),
    prisma.stockMovement.findMany({
      where: {
        createdAt: { gte: params.sinceDate },
        ...(params.locationId ? { locationId: params.locationId } : {}),
      },
      select: {
        qty: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    balances,
    reorderRules,
    inTransitLines,
    activeSkuCount,
    pendingApprovals: pendingRequests + pendingTransfers,
    recentMovements,
  };
}
