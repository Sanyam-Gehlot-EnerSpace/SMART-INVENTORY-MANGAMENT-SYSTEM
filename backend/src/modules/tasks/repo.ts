import { prisma } from '../../lib/db.js';

export async function findIncomingTransfersForLocations(locationIds: string[] | null) {
  if (locationIds !== null && locationIds.length === 0) {
    return [];
  }

  return prisma.transfer.findMany({
    where: {
      status: 'IN_TRANSIT',
      ...(locationIds !== null ? { toLocationId: { in: locationIds } } : {}),
    },
    include: {
      fromLocation: { select: { name: true } },
      lines: { select: { id: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function findSentBackRequestsForUser(userId: string) {
  return prisma.request.findMany({
    where: {
      requestedById: userId,
      status: 'SENT_BACK',
    },
    include: {
      item: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}
