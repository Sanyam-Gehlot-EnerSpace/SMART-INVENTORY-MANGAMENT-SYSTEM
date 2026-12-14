import type { Prisma, RequestStatus, RequestType } from '@prisma/client';
import { decimalToQty } from '../../lib/serializers.js';
import type { AuthUser } from '../../lib/types.js';

export interface RequestRecord {
  id: string;
  type: RequestType;
  status: RequestStatus;
  itemId: string | null;
  locationId: string;
  binId: string | null;
  qtyDelta: Prisma.Decimal | null;
  systemQty: Prisma.Decimal | null;
  reasonCode: string | null;
  note: string | null;
  photoUrls: unknown;
  newItem: unknown;
  requestedBy: { id: string; name: string };
  decidedBy: { id: string; name: string } | null;
  decisionComment: string | null;
  createdAt: Date;
  decidedAt: Date | null;
}

export function serializeRequest(reqRecord: RequestRecord, viewer: AuthUser) {
  const photoUrls = Array.isArray(reqRecord.photoUrls)
    ? (reqRecord.photoUrls as string[])
    : [];

  return {
    id: reqRecord.id,
    type: reqRecord.type,
    status: reqRecord.status,
    ...(reqRecord.itemId ? { itemId: reqRecord.itemId } : {}),
    locationId: reqRecord.locationId,
    ...(reqRecord.binId ? { binId: reqRecord.binId } : {}),
    ...(reqRecord.qtyDelta !== null ? { qtyDelta: decimalToQty(reqRecord.qtyDelta) } : {}),
    ...(viewer.role === 'ADMIN' && reqRecord.systemQty !== null
      ? { systemQty: decimalToQty(reqRecord.systemQty) }
      : {}),
    ...(reqRecord.reasonCode ? { reasonCode: reqRecord.reasonCode } : {}),
    ...(reqRecord.note ? { note: reqRecord.note } : {}),
    photoUrls,
    ...(reqRecord.newItem !== null && reqRecord.newItem !== undefined
      ? { newItem: reqRecord.newItem }
      : {}),
    requestedBy: {
      id: reqRecord.requestedBy.id,
      name: reqRecord.requestedBy.name,
    },
    ...(reqRecord.decidedBy
      ? {
          decidedBy: {
            id: reqRecord.decidedBy.id,
            name: reqRecord.decidedBy.name,
          },
        }
      : {}),
    ...(reqRecord.decisionComment ? { decisionComment: reqRecord.decisionComment } : {}),
    createdAt: reqRecord.createdAt.toISOString(),
    ...(reqRecord.decidedAt ? { decidedAt: reqRecord.decidedAt.toISOString() } : {}),
  };
}
