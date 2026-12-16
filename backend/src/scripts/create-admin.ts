import 'dotenv/config';
import { Role, UserStatus } from '@prisma/client';
import argon2 from 'argon2';
import { prisma } from '../lib/db.js';
import {
  assertEmail,
  assertOptionalPhone,
  assertPasswordStrength,
  assertUserName,
} from '../lib/validators.js';

const FORBIDDEN_DEFAULT_PASSWORDS = new Set([
  'Admin@1234',
  'Staff@1234',
  'Password@123',
]);

async function main() {
  const rawName = process.env.ADMIN_NAME ?? 'System Administrator';
  const rawEmail = process.env.ADMIN_EMAIL;
  const rawPhone = process.env.ADMIN_PHONE;
  const rawPassword = process.env.ADMIN_PASSWORD;

  if (!rawEmail || !rawPassword) {
    throw new Error(
      'ADMIN_EMAIL and ADMIN_PASSWORD environment variables are required to create the first admin.',
    );
  }

  const name = assertUserName(rawName, 'ADMIN_NAME');
  const email = assertEmail(rawEmail, 'ADMIN_EMAIL');
  const phone = assertOptionalPhone(rawPhone, 'ADMIN_PHONE') ?? null;
  const password = assertPasswordStrength(rawPassword, 'ADMIN_PASSWORD');

  if (FORBIDDEN_DEFAULT_PASSWORDS.has(password)) {
    throw new Error('Refusing weak or default demo password for production admin.');
  }

  const passwordHash = await argon2.hash(password);
  const allPermissions = {
    viewCost: true,
    editItems: true,
    createTransfers: true,
    exportData: true,
    printLabels: true,
    approveSmallAdjustments: true,
    approvalLimitQty: 999999,
  };

  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      name,
      ...(phone ? { phone } : {}),
      passwordHash,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
      failedLogins: 0,
      permissions: allPermissions,
    },
    create: {
      name,
      email,
      phone,
      passwordHash,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
      permissions: allPermissions,
    },
  });

  const activeLocations = await prisma.location.findMany({
    where: { active: true },
    select: { id: true },
  });
  if (activeLocations.length > 0) {
    await prisma.userLocation.createMany({
      data: activeLocations.map((loc) => ({ userId: admin.id, locationId: loc.id })),
      skipDuplicates: true,
    });
  }

  console.log(
    JSON.stringify({
      ok: true,
      id: admin.id,
      email: admin.email,
      role: admin.role,
      assignedLocations: activeLocations.length,
    }),
  );
}

main()
  .catch((err) => {
    console.error('Failed to bootstrap admin user:', err instanceof Error ? err.message : err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
