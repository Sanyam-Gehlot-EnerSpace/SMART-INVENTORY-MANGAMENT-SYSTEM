import argon2 from 'argon2';
import { env } from '../../config/env.js';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { assertNonEmptyString, assertPasswordStrength } from '../../lib/validators.js';
import {
  generateRefreshToken,
  hashToken,
  signAccessToken,
} from '../../middleware/auth.js';
import { serializeUser, type SerializedUser } from '../users/serializer.js';
import * as repo from './repo.js';

const MAX_FAILED_LOGINS = 5;

function getRefreshExpiresAt(): Date {
  return new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: SerializedUser;
}

export async function login(params: {
  identifier: string;
  password: string;
  device?: string;
  ip?: string;
}): Promise<LoginResult> {
  const identifier = assertNonEmptyString(params.identifier, 'identifier', { maxLength: 160 });
  const password = assertNonEmptyString(params.password, 'password', { maxLength: 128 });
  const user = await repo.findUserByIdentifier(identifier);

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email/phone or password');
  }

  if (user.status === 'LOCKED') {
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      'Account locked after repeated failed login attempts',
    );
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Account is not active');
  }

  const passwordMatches = await argon2.verify(user.passwordHash, password);
  if (!passwordMatches) {
    const nextFailedLogins = user.failedLogins + 1;
    const shouldLock = nextFailedLogins >= MAX_FAILED_LOGINS;
    await repo.recordFailedLogin(user.id, nextFailedLogins, shouldLock);

    if (shouldLock) {
      await writeAuditLog(prisma, {
        userId: user.id,
        action: 'ACCOUNT_LOCKED',
        entity: 'user',
        entityId: user.id,
        new: { failedLogins: nextFailedLogins, status: 'LOCKED' },
        device: params.device,
        ip: params.ip,
      });
    }

    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email/phone or password');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);

  await repo.recordSuccessfulLogin({
    userId: user.id,
    tokenHash,
    device: params.device ?? null,
    expiresAt: getRefreshExpiresAt(),
    resetFailedLogins: user.failedLogins > 0,
  });

  await writeAuditLog(prisma, {
    userId: user.id,
    action: 'LOGIN_SUCCESS',
    entity: 'user',
    entityId: user.id,
    device: params.device,
    ip: params.ip,
  });

  return {
    accessToken,
    refreshToken,
    user: serializeUser(user),
  };
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
}

export async function refresh(params: {
  rawRefreshToken?: string;
  device?: string;
}): Promise<RefreshResult> {
  if (!params.rawRefreshToken) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid refresh token');
  }

  const tokenHash = hashToken(params.rawRefreshToken);
  const tokenRecord = await repo.findRefreshTokenByHash(tokenHash);

  if (!tokenRecord) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid refresh token');
  }

  if (tokenRecord.revokedAt !== null) {
    // Reuse detection: revoke all active sessions for the user.
    await repo.revokeAllRefreshTokensForUser(tokenRecord.userId);
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token has been revoked');
  }

  if (tokenRecord.expiresAt <= new Date() || tokenRecord.user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token is expired or user is inactive');
  }

  const newRefreshToken = generateRefreshToken();
  const newTokenHash = hashToken(newRefreshToken);

  await repo.rotateRefreshToken({
    oldTokenId: tokenRecord.id,
    userId: tokenRecord.userId,
    newTokenHash,
    device: params.device ?? null,
    expiresAt: getRefreshExpiresAt(),
  });

  const accessToken = signAccessToken(tokenRecord.user);
  return {
    accessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logout(params: {
  userId: string;
  rawRefreshToken?: string;
  device?: string;
  ip?: string;
}): Promise<void> {
  if (params.rawRefreshToken) {
    await repo.revokeRefreshTokenByHash(hashToken(params.rawRefreshToken), params.userId);
  } else {
    await repo.revokeAllRefreshTokensForUser(params.userId);
  }

  await writeAuditLog(prisma, {
    userId: params.userId,
    action: 'LOGOUT',
    entity: 'user',
    entityId: params.userId,
    device: params.device,
    ip: params.ip,
  });
}

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
  device?: string;
  ip?: string;
}): Promise<void> {
  const currentPassword = assertNonEmptyString(params.currentPassword, 'currentPassword', {
    maxLength: 128,
  });
  const newPassword = assertPasswordStrength(params.newPassword, 'newPassword');
  if (currentPassword === newPassword) {
    throw new AppError(400, 'VALIDATION_ERROR', 'New password must differ from current password', [
      { field: 'newPassword', message: 'Must be different from current password' },
    ]);
  }

  const user = await repo.findUserById(params.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const matches = await argon2.verify(user.passwordHash, currentPassword);
  if (!matches) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect', [
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
  }

  const newHash = await argon2.hash(newPassword);
  await repo.updatePassword(user.id, newHash);

  await writeAuditLog(prisma, {
    userId: user.id,
    action: 'PASSWORD_CHANGED',
    entity: 'user',
    entityId: user.id,
    device: params.device,
    ip: params.ip,
  });
}
