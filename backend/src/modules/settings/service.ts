import type { Prisma } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { decimalToQty } from '../../lib/serializers.js';
import { assertNonEmptyString, assertQuantity } from '../../lib/validators.js';
import type { ActorMeta } from '../master-data/service.js';
import * as repo from './repo.js';

export interface ReasonCodeDto {
  code: string;
  label: string;
  appliesTo: string[];
}

export interface SettingsDto {
  transferApprovalQty: number;
  adjustmentApprovalQty: number;
  photoRequiredAboveQty: number;
  reasonCodes: ReasonCodeDto[];
}

const DEFAULT_SETTINGS: SettingsDto = {
  transferApprovalQty: 20,
  adjustmentApprovalQty: 5,
  photoRequiredAboveQty: 3,
  reasonCodes: [
    { code: 'BROKEN_IN_HANDLING', label: 'Broken during handling', appliesTo: ['DAMAGE', 'ADJUSTMENT'] },
    { code: 'CYCLE_COUNT_VARIANCE', label: 'Cycle count variance', appliesTo: ['ADJUSTMENT'] },
    { code: 'EXPIRED_SHELF', label: 'Expired on shelf', appliesTo: ['EXPIRED', 'WRITE_OFF'] },
    { code: 'SUPPLIER_DEFECT', label: 'Supplier defect', appliesTo: ['DAMAGE', 'WRITE_OFF'] },
  ],
};

function serializeSettings(row: {
  transferApprovalQty: Prisma.Decimal;
  adjustmentApprovalQty: Prisma.Decimal;
  photoRequiredAboveQty: Prisma.Decimal;
  reasonCodes: unknown;
}): SettingsDto {
  return {
    transferApprovalQty: decimalToQty(row.transferApprovalQty),
    adjustmentApprovalQty: decimalToQty(row.adjustmentApprovalQty),
    photoRequiredAboveQty: decimalToQty(row.photoRequiredAboveQty),
    reasonCodes: Array.isArray(row.reasonCodes) ? (row.reasonCodes as ReasonCodeDto[]) : [],
  };
}

export async function getSettings(): Promise<SettingsDto> {
  const existing = await repo.findSystemSettings();
  if (!existing) {
    const created = await repo.upsertSystemSettings({
      ...DEFAULT_SETTINGS,
      reasonCodes: DEFAULT_SETTINGS.reasonCodes as unknown as Prisma.InputJsonValue,
    });
    return serializeSettings(created);
  }
  return serializeSettings(existing);
}

export async function updateSettings(
  input: SettingsDto,
  actor: ActorMeta,
): Promise<SettingsDto> {
  const transferApprovalQty = assertQuantity(input.transferApprovalQty, 'transferApprovalQty', {
    min: 0,
    max: 1_000_000,
  });
  const adjustmentApprovalQty = assertQuantity(
    input.adjustmentApprovalQty,
    'adjustmentApprovalQty',
    { min: 0, max: 1_000_000 },
  );
  const photoRequiredAboveQty = assertQuantity(
    input.photoRequiredAboveQty,
    'photoRequiredAboveQty',
    { min: 0, max: 1_000_000 },
  );

  if (!Array.isArray(input.reasonCodes) || input.reasonCodes.length > 100) {
    throw new AppError(400, 'VALIDATION_ERROR', 'reasonCodes must contain at most 100 entries', [
      { field: 'reasonCodes', message: 'Must be an array of at most 100 entries' },
    ]);
  }
  const normalizedReasonCodes = input.reasonCodes.map((rc, i) => ({
    code: assertNonEmptyString(rc.code, `reasonCodes.${i}.code`, { maxLength: 64 }),
    label: assertNonEmptyString(rc.label, `reasonCodes.${i}.label`, { maxLength: 120 }),
    appliesTo: Array.isArray(rc.appliesTo) ? rc.appliesTo : [],
  }));

  return prisma.$transaction(async (tx) => {
    const previous = await tx.setting.findUnique({ where: { key: 'system' } });
    const updated = await tx.setting.upsert({
      where: { key: 'system' },
      update: {
        transferApprovalQty,
        adjustmentApprovalQty,
        photoRequiredAboveQty,
        reasonCodes: normalizedReasonCodes as unknown as Prisma.InputJsonValue,
      },
      create: {
        key: 'system',
        transferApprovalQty,
        adjustmentApprovalQty,
        photoRequiredAboveQty,
        reasonCodes: normalizedReasonCodes as unknown as Prisma.InputJsonValue,
      },
    });

    const serialized = serializeSettings(updated);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'SETTINGS_UPDATED',
      entity: 'settings',
      entityId: updated.id,
      old: previous ? serializeSettings(previous) : undefined,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });

    return serialized;
  });
}
