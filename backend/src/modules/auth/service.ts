import type { ThemePreference } from '@prisma/client';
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
  signTwoFactorChallengeToken,
  verifyTwoFactorChallengeToken,
} from '../../middleware/auth.js';
import { serializeUser, type SerializedUser } from '../users/serializer.js';
import * as repo from './repo.js';
import {
  buildOtpAuthUri,
  consumeBackupCode,
  generateBackupCodes,
  generateBase32Secret,
  verifyTotp,
} from './totp.js';

const MAX_FAILED_LOGINS = 5;

function getRefreshExpiresAt(): Date {
  return new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
}

export type LoginResult =
  | {
      requiresTwoFactor: false;
      accessToken: string;
      refreshToken: string;
      user: SerializedUser;
    }
  | {
      requiresTwoFactor: true;
      challengeToken: string;
    };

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

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    return {
      requiresTwoFactor: true,
      challengeToken: signTwoFactorChallengeToken(user),
    };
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
    requiresTwoFactor: false,
    accessToken,
    refreshToken,
    user: serializeUser(user),
  };
}

export async function verifyTwoFactorLogin(params: {
  challengeToken: string;
  code: string;
  device?: string;
  ip?: string;
}): Promise<{
  accessToken: string;
  refreshToken: string;
  user: SerializedUser;
}> {
  const challenge = verifyTwoFactorChallengeToken(params.challengeToken);
  const user = await repo.findUserById(challenge.sub);

  if (!user || user.sessionVersion !== challenge.sessionVersion) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired two-factor challenge');
  }
  if (user.status === 'LOCKED') {
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      'Account locked after repeated failed login attempts',
    );
  }
  if (user.status !== 'ACTIVE' || !user.twoFactorEnabled || !user.twoFactorSecret) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Two-factor login is not active for this account');
  }

  const totpValid = verifyTotp(user.twoFactorSecret, params.code);
  let backupUsed = false;
  let remainingHashes: string[] = [];

  if (!totpValid) {
    const backup = consumeBackupCode(user.twoFactorBackupCodes, params.code);
    if (backup.matched) {
      backupUsed = true;
      remainingHashes = backup.remainingHashes;
    } else {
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

      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid verification code');
    }
  }

  if (backupUsed) {
    await repo.updateTwoFactorBackupCodes(user.id, remainingHashes);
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
    new: { method: backupUsed ? '2fa_backup_code' : '2fa_totp' },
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

export async function setupTwoFactor(params: {
  userId: string;
}): Promise<{ secret: string; otpauthUri: string }> {
  const user = await repo.findUserById(params.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const secret = generateBase32Secret();
  await repo.setPendingTwoFactorSecret(user.id, secret);

  return {
    secret,
    otpauthUri: buildOtpAuthUri({ secret, email: user.email }),
  };
}

export async function enableTwoFactor(params: {
  userId: string;
  code: string;
  device?: string;
  ip?: string;
}): Promise<{ enabled: boolean; backupCodes: string[] }> {
  const user = await repo.findUserById(params.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  if (!user.twoFactorPendingSecret) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Begin two-factor setup first', [
      { field: 'code', message: 'Begin two-factor setup before verifying a code' },
    ]);
  }

  if (!verifyTotp(user.twoFactorPendingSecret, params.code)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid authenticator code', [
      { field: 'code', message: 'Invalid authenticator code' },
    ]);
  }

  const backupCodes = generateBackupCodes(8);
  await repo.enableTwoFactor(user.id, user.twoFactorPendingSecret, backupCodes.hashes);

  await writeAuditLog(prisma, {
    userId: user.id,
    action: 'TWO_FACTOR_ENABLED',
    entity: 'user',
    entityId: user.id,
    device: params.device,
    ip: params.ip,
  });

  return {
    enabled: true,
    backupCodes: backupCodes.plaintext,
  };
}

export async function disableTwoFactor(params: {
  userId: string;
  password: string;
  code: string;
  device?: string;
  ip?: string;
}): Promise<void> {
  const user = await repo.findUserById(params.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const passwordMatches = await argon2.verify(user.passwordHash, params.password);
  if (!passwordMatches) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Current password is incorrect', [
      { field: 'password', message: 'Current password is incorrect' },
    ]);
  }

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    const totpValid = verifyTotp(user.twoFactorSecret, params.code);
    const backupValid =
      !totpValid && consumeBackupCode(user.twoFactorBackupCodes, params.code).matched;
    if (!totpValid && !backupValid) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid authenticator or backup code', [
        { field: 'code', message: 'Invalid authenticator or backup code' },
      ]);
    }
  }

  await repo.disableTwoFactor(user.id);

  await writeAuditLog(prisma, {
    userId: user.id,
    action: 'TWO_FACTOR_DISABLED',
    entity: 'user',
    entityId: user.id,
    device: params.device,
    ip: params.ip,
  });
}

const VALID_THEMES = new Set<ThemePreference>([
  'CLASSIC',
  'OCEAN',
  'TEAL',
  'LAVENDER',
  'SAND',
  'SLATE',
]);

export async function updatePreferences(params: {
  userId: string;
  theme: unknown;
  device?: string;
  ip?: string;
}): Promise<SerializedUser> {
  if (typeof params.theme !== 'string' || !VALID_THEMES.has(params.theme as ThemePreference)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid theme preference', [
      { field: 'theme', message: 'Theme must be one of CLASSIC, OCEAN, TEAL, LAVENDER, SAND, SLATE' },
    ]);
  }

  const user = await repo.findUserById(params.userId);
  if (!user || user.status !== 'ACTIVE') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
  }

  const updated = await repo.updateThemePreference(user.id, params.theme as ThemePreference);

  await writeAuditLog(prisma, {
    userId: user.id,
    action: 'PREFERENCES_UPDATED',
    entity: 'user',
    entityId: user.id,
    old: { theme: user.theme },
    new: { theme: updated.theme },
    device: params.device,
    ip: params.ip,
  });

  return serializeUser(updated);
}
