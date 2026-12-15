import crypto from 'node:crypto';
import type { Prisma, Role, UserStatus } from '@prisma/client';
import argon2 from 'argon2';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import {
  assertEmail,
  assertOptionalPhone,
  assertQuantity,
  assertUserName,
  assertUuid,
} from '../../lib/validators.js';
import type { UserPermissions } from '../../lib/types.js';
import * as repo from './repo.js';
import { normalizePermissions, serializeUser, type SerializedUser } from './serializer.js';

function generateTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!';
  const all = upper + lower + digits + symbols;

  const chars = [
    upper[crypto.randomInt(upper.length)]!,
    lower[crypto.randomInt(lower.length)]!,
    digits[crypto.randomInt(digits.length)]!,
    symbols[crypto.randomInt(symbols.length)]!,
  ];

  for (let i = 0; i < 8; i++) {
    chars.push(all[crypto.randomInt(all.length)]!);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }

  return chars.join('');
}

async function assertValidLocationIds(
  locationIds: string[],
  options: { required?: boolean } = {},
): Promise<string[]> {
  if (!Array.isArray(locationIds)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'locationIds must be an array', [
      { field: 'locationIds', message: 'Must be an array of location IDs' },
    ]);
  }
  const uniqueIds = [
    ...new Set(locationIds.map((id, i) => assertUuid(id, `locationIds.${i}`))),
  ];
  if (uniqueIds.length === 0) {
    if (options.required) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'At least one location must be assigned',
        [{ field: 'locationIds', message: 'At least one location is required' }],
      );
    }
    return [];
  }
  const found = await repo.findLocationsByIds(uniqueIds);
  if (found.length !== uniqueIds.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'One or more locationIds do not exist', [
      { field: 'locationIds', message: 'Contains invalid location ID' },
    ]);
  }
  return uniqueIds;
}

export async function listUsers(params: {
  page: number;
  limit: number;
  skip: number;
  q?: string;
}) {
  const { users, total } = await repo.listUsers({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
  });
  return {
    users: users.map(serializeUser),
    meta: {
      page: params.page,
      limit: params.limit,
      total,
    },
  };
}

export async function getUserById(id: string): Promise<SerializedUser> {
  const user = await repo.findUserById(id);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return serializeUser(user);
}

export async function createUser(
  input: {
    name: string;
    email: string;
    phone?: string;
    role: Role;
    permissions: UserPermissions;
    locationIds: string[];
  },
  actor: { id: string; device?: string; ip?: string },
): Promise<SerializedUser & { tempPassword: string }> {
  const name = assertUserName(input.name, 'name');
  const email = assertEmail(input.email, 'email');
  const phone = assertOptionalPhone(input.phone, 'phone') ?? null;

  if (input.role !== 'ADMIN' && input.role !== 'STAFF') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Role is required', [
      { field: 'role', message: 'Role must be ADMIN or STAFF' },
    ]);
  }

  const existingByEmail = await repo.findUserByEmail(email);
  if (existingByEmail) {
    throw new AppError(409, 'DUPLICATE_EMAIL', 'Email is already in use', [
      { field: 'email', message: 'Email is already in use' },
    ]);
  }

  if (phone) {
    const existingByPhone = await repo.findUserByPhone(phone);
    if (existingByPhone) {
      throw new AppError(409, 'DUPLICATE_PHONE', 'Phone number is already in use', [
        { field: 'phone', message: 'Phone number is already in use' },
      ]);
    }
  }

  const locationIds = await assertValidLocationIds(input.locationIds, { required: true });
  const tempPassword = generateTempPassword();
  const passwordHash = await argon2.hash(tempPassword);
  const normalizedPermissions = normalizePermissions(input.permissions);
  assertQuantity(normalizedPermissions.approvalLimitQty, 'permissions.approvalLimitQty', {
    min: 0,
    max: 1_000_000,
  });

  const created = await repo.createUser({
    name,
    email,
    phone,
    passwordHash,
    role: input.role,
    permissions: normalizedPermissions as unknown as Prisma.InputJsonValue,
    locationIds,
  });

  const serialized = serializeUser(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'USER_CREATED',
    entity: 'user',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });

  return {
    ...serialized,
    tempPassword,
  };
}

export async function updateUser(
  id: string,
  input: {
    name?: string;
    email?: string;
    phone?: string;
    role?: Role;
    status?: UserStatus;
    permissions?: UserPermissions;
    locationIds?: string[];
  },
  actor: { id: string; device?: string; ip?: string },
): Promise<SerializedUser> {
  const existing = await repo.findUserById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const name =
    input.name !== undefined
      ? assertUserName(input.name, 'name')
      : undefined;
  const email = input.email !== undefined ? assertEmail(input.email, 'email') : undefined;
  if (email !== undefined && email !== existing.email) {
    const duplicate = await repo.findUserByEmail(email);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(409, 'DUPLICATE_EMAIL', 'Email is already in use', [
        { field: 'email', message: 'Email is already in use' },
      ]);
    }
  }

  const parsedPhone =
    input.phone !== undefined ? assertOptionalPhone(input.phone, 'phone') : undefined;
  const phone =
    input.phone !== undefined ? (parsedPhone ?? null) : undefined;
  if (phone && phone !== existing.phone) {
    const duplicate = await repo.findUserByPhone(phone);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(409, 'DUPLICATE_PHONE', 'Phone number is already in use', [
        { field: 'phone', message: 'Phone number is already in use' },
      ]);
    }
  }

  const locationIds =
    input.locationIds !== undefined
      ? await assertValidLocationIds(input.locationIds, { required: true })
      : undefined;

  let nextPermissions: Prisma.InputJsonValue | undefined;
  if (input.permissions !== undefined) {
    const normalized = normalizePermissions(input.permissions);
    assertQuantity(normalized.approvalLimitQty, 'permissions.approvalLimitQty', {
      min: 0,
      max: 1_000_000,
    });
    nextPermissions = normalized as unknown as Prisma.InputJsonValue;
  }

  const shouldResetFailedLogins = input.status === 'ACTIVE' && existing.failedLogins > 0;
  const shouldRevokeTokens =
    input.status !== undefined && input.status !== 'ACTIVE';

  const updated = await repo.updateUser(id, {
    name,
    email,
    phone,
    role: input.role,
    status: input.status,
    failedLogins: shouldResetFailedLogins ? 0 : undefined,
    permissions: nextPermissions,
    locationIds,
    revokeTokens: shouldRevokeTokens,
  });

  const oldSerialized = serializeUser(existing);
  const newSerialized = serializeUser(updated);

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'USER_UPDATED',
    entity: 'user',
    entityId: id,
    old: oldSerialized,
    new: newSerialized,
    device: actor.device,
    ip: actor.ip,
  });

  return newSerialized;
}

export async function resetUserPassword(
  id: string,
  actor: { id: string; device?: string; ip?: string },
): Promise<{ tempPassword: string }> {
  const existing = await repo.findUserById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const tempPassword = generateTempPassword();
  const passwordHash = await argon2.hash(tempPassword);
  const nextStatus: UserStatus = existing.status === 'LOCKED' ? 'ACTIVE' : existing.status;

  await repo.resetUserPassword(id, passwordHash, nextStatus);

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'USER_PASSWORD_RESET',
    entity: 'user',
    entityId: id,
    new: { mustChangePassword: true, status: nextStatus },
    device: actor.device,
    ip: actor.ip,
  });

  return { tempPassword };
}

export async function forceLogoutUser(
  id: string,
  actor: { id: string; device?: string; ip?: string },
): Promise<void> {
  const existing = await repo.findUserById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  await repo.forceLogoutUser(id);

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'USER_FORCE_LOGOUT',
    entity: 'user',
    entityId: id,
    device: actor.device,
    ip: actor.ip,
  });
}
