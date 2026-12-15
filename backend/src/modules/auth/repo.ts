import type { ThemePreference } from '@prisma/client';
import { prisma } from '../../lib/db.js';
import { normalizeIndianPhoneDigits } from '../../lib/validators.js';

export async function findUserByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  const normalizedEmail = trimmed.toLowerCase();
  const normalizedPhone = normalizeIndianPhoneDigits(trimmed);
  const phoneCandidates = [...new Set([trimmed, normalizedPhone].filter((p) => p.length > 0))];

  return prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, { phone: { in: phoneCandidates } }],
    },
    include: {
      userLocations: {
        select: { locationId: true },
      },
    },
  });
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

export async function recordFailedLogin(
  userId: string,
  failedLogins: number,
  shouldLock: boolean,
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      failedLogins,
      ...(shouldLock ? { status: 'LOCKED' } : {}),
    },
  });
}

export async function recordSuccessfulLogin(params: {
  userId: string;
  tokenHash: string;
  device: string | null;
  expiresAt: Date;
  resetFailedLogins: boolean;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (params.resetFailedLogins) {
      await tx.user.update({
        where: { id: params.userId },
        data: { failedLogins: 0 },
      });
    }
    await tx.refreshToken.create({
      data: {
        userId: params.userId,
        tokenHash: params.tokenHash,
        device: params.device,
        expiresAt: params.expiresAt,
      },
    });
  });
}

export async function findRefreshTokenByHash(tokenHash: string) {
  return prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          userLocations: {
            select: { locationId: true },
          },
        },
      },
    },
  });
}

export async function rotateRefreshToken(params: {
  oldTokenId: string;
  userId: string;
  newTokenHash: string;
  device: string | null;
  expiresAt: Date;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: params.oldTokenId },
      data: { revokedAt: new Date() },
    });
    await tx.refreshToken.create({
      data: {
        userId: params.userId,
        tokenHash: params.newTokenHash,
        device: params.device,
        expiresAt: params.expiresAt,
      },
    });
  });
}

export async function revokeRefreshTokenByHash(
  tokenHash: string,
  userId: string,
): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      userId,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllRefreshTokensForUser(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
}

export async function updatePassword(userId: string, passwordHash: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      mustChangePassword: false,
    },
  });
}

export async function setPendingTwoFactorSecret(
  userId: string,
  pendingSecret: string,
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorPendingSecret: pendingSecret,
    },
  });
}

export async function enableTwoFactor(
  userId: string,
  secret: string,
  backupCodeHashes: string[],
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: true,
      twoFactorSecret: secret,
      twoFactorPendingSecret: null,
      twoFactorBackupCodes: backupCodeHashes,
    },
  });
}

export async function updateTwoFactorBackupCodes(
  userId: string,
  remainingHashes: string[],
): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorBackupCodes: remainingHashes,
    },
  });
}

export async function disableTwoFactor(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      twoFactorEnabled: false,
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorBackupCodes: [],
    },
  });
}

export async function updateThemePreference(userId: string, theme: ThemePreference) {
  return prisma.user.update({
    where: { id: userId },
    data: { theme },
    include: {
      userLocations: {
        select: { locationId: true },
      },
    },
  });
}
