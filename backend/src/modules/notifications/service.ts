import type { NotificationType, Prisma } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import * as repo from './repo.js';

export interface SerializedNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  refType?: string;
  refId?: string;
  read: boolean;
  createdAt: string;
}

function serializeNotification(n: {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  refType: string | null;
  refId: string | null;
  read: boolean;
  createdAt: Date;
}): SerializedNotification {
  return {
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    ...(n.refType ? { refType: n.refType } : {}),
    ...(n.refId ? { refId: n.refId } : {}),
    read: n.read,
    createdAt: n.createdAt.toISOString(),
  };
}

export async function listNotifications(
  params: {
    page: number;
    limit: number;
    skip: number;
    unread?: boolean;
  },
  userId: string,
) {
  const where: Prisma.NotificationWhereInput = {
    userId,
    ...(params.unread !== undefined ? { read: !params.unread } : {}),
  };

  const { rows, total } = await repo.listNotifications({
    where,
    skip: params.skip,
    limit: params.limit,
  });

  return {
    data: rows.map(serializeNotification),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function markNotificationRead(
  id: string,
  userId: string,
): Promise<SerializedNotification> {
  const existing = await repo.findNotificationForUser(id, userId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Notification not found');
  }

  const updated = existing.read
    ? existing
    : await repo.markNotificationRead(existing.id);

  return serializeNotification(updated);
}
