import type { MovementType, Prisma } from '@prisma/client';
import { decimalToQty } from '../../lib/serializers.js';

export interface MovementRecord {
  id: string;
  type: MovementType;
  itemId: string;
  locationId: string;
  binId: string | null;
  qty: Prisma.Decimal;
  reasonCode: string | null;
  note: string | null;
  userId: string;
  approvedById: string | null;
  reversalOfId: string | null;
  createdAt: Date;
  item: { name: string };
  user: { name: string };
}

export interface SerializedMovement {
  id: string;
  type: MovementType;
  itemId: string;
  itemName: string;
  locationId: string;
  binId?: string;
  qty: number;
  reasonCode?: string;
  note?: string;
  userId: string;
  userName: string;
  approvedById?: string;
  createdAt: string;
  reversalOfId?: string;
}

export function serializeMovement(m: MovementRecord): SerializedMovement {
  return {
    id: m.id,
    type: m.type,
    itemId: m.itemId,
    itemName: m.item.name,
    locationId: m.locationId,
    ...(m.binId ? { binId: m.binId } : {}),
    qty: decimalToQty(m.qty),
    ...(m.reasonCode ? { reasonCode: m.reasonCode } : {}),
    ...(m.note ? { note: m.note } : {}),
    userId: m.userId,
    userName: m.user.name,
    ...(m.approvedById ? { approvedById: m.approvedById } : {}),
    createdAt: m.createdAt.toISOString(),
    ...(m.reversalOfId ? { reversalOfId: m.reversalOfId } : {}),
  };
}
