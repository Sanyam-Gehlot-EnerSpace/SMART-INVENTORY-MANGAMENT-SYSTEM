import type { Prisma } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { decimalToQty } from '../../lib/serializers.js';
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
  const previous = await repo.findSystemSettings();
  const updated = await repo.upsertSystemSettings({
    transferApprovalQty: input.transferApprovalQty,
    adjustmentApprovalQty: input.adjustmentApprovalQty,
    photoRequiredAboveQty: input.photoRequiredAboveQty,
    reasonCodes: input.reasonCodes as unknown as Prisma.InputJsonValue,
  });

  const serialized = serializeSettings(updated);
  await writeAuditLog(prisma, {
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
}
