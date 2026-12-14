import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function findSystemSettings() {
  return prisma.setting.findUnique({ where: { key: 'system' } });
}

export async function upsertSystemSettings(data: {
  transferApprovalQty: number;
  adjustmentApprovalQty: number;
  photoRequiredAboveQty: number;
  reasonCodes: Prisma.InputJsonValue;
}) {
  return prisma.setting.upsert({
    where: { key: 'system' },
    update: {
      transferApprovalQty: data.transferApprovalQty,
      adjustmentApprovalQty: data.adjustmentApprovalQty,
      photoRequiredAboveQty: data.photoRequiredAboveQty,
      reasonCodes: data.reasonCodes,
    },
    create: {
      key: 'system',
      transferApprovalQty: data.transferApprovalQty,
      adjustmentApprovalQty: data.adjustmentApprovalQty,
      photoRequiredAboveQty: data.photoRequiredAboveQty,
      reasonCodes: data.reasonCodes,
    },
  });
}
