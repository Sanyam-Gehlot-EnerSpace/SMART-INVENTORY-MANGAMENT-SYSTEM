import type { Prisma, Role, UserStatus } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function listUsers(params: {
  skip: number;
  limit: number;
  q?: string;
}) {
  const query = params.q?.trim();
  const where: Prisma.UserWhereInput = query
    ? {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
          { phone: { contains: query, mode: 'insensitive' } },
        ],
      }
    : {};

  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        userLocations: {
          select: { locationId: true },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  return { users, total };
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    include: {
      userLocations: {
        select: { locationId: true },
      },
    },
  });
}

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });
}

export async function findUserByPhone(phone: string) {
  return prisma.user.findUnique({
    where: { phone: phone.trim() },
  });
}

export async function findLocationsByIds(ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  return prisma.location.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
}

export async function createUser(data: {
  name: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: Role;
  permissions: Prisma.InputJsonValue;
  locationIds: string[];
}) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        passwordHash: data.passwordHash,
        role: data.role,
        status: 'ACTIVE',
        mustChangePassword: true,
        permissions: data.permissions,
        userLocations:
          data.locationIds.length > 0
            ? {
                createMany: {
                  data: data.locationIds.map((locationId) => ({ locationId })),
                },
              }
            : undefined,
      },
      include: {
        userLocations: {
          select: { locationId: true },
        },
      },
    });
    return user;
  });
}

export async function updateUser(
  id: string,
  data: {
    name?: string;
    email?: string;
    phone?: string | null;
    role?: Role;
    status?: UserStatus;
    failedLogins?: number;
    permissions?: Prisma.InputJsonValue;
    locationIds?: string[];
    revokeTokens?: boolean;
  },
) {
  return prisma.$transaction(async (tx) => {
    if (data.locationIds !== undefined) {
      await tx.userLocation.deleteMany({ where: { userId: id } });
      if (data.locationIds.length > 0) {
        await tx.userLocation.createMany({
          data: data.locationIds.map((locationId) => ({ userId: id, locationId })),
        });
      }
    }

    if (data.revokeTokens) {
      await tx.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    return tx.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.failedLogins !== undefined ? { failedLogins: data.failedLogins } : {}),
        ...(data.permissions !== undefined ? { permissions: data.permissions } : {}),
      },
      include: {
        userLocations: {
          select: { locationId: true },
        },
      },
    });
  });
}

export async function resetUserPassword(
  id: string,
  passwordHash: string,
  nextStatus: UserStatus,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        failedLogins: 0,
        status: nextStatus,
        sessionVersion: { increment: 1 },
      },
    });
    await tx.refreshToken.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}

export async function forceLogoutUser(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        sessionVersion: { increment: 1 },
      },
    });
    await tx.refreshToken.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
}
