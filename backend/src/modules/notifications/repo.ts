import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function listNotifications(params: {
  where: Prisma.NotificationWhereInput;
  skip: number;
  limit: number;
}) {
  const [rows, total] = await prisma.$transaction([
    prisma.notification.findMany({
      where: params.where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.notification.count({ where: params.where }),
  ]);

  return { rows, total };
}

export async function findNotificationForUser(id: string, userId: string) {
  return prisma.notification.findFirst({
    where: { id, userId },
  });
}

export async function markNotificationRead(id: string) {
  return prisma.notification.update({
    where: { id },
    data: { read: true },
  });
}
