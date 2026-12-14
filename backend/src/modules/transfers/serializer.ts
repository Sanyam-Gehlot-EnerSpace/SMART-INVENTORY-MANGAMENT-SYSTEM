import type { Prisma, TransferStatus } from '@prisma/client';
import { decimalToQty } from '../../lib/serializers.js';

export interface TransferRecord {
  id: string;
  number: string;
  fromLocationId: string;
  toLocationId: string;
  status: TransferStatus;
  lines: Array<{
    itemId: string;
    sentQty: Prisma.Decimal;
    receivedQty: Prisma.Decimal | null;
    item: { name: string };
  }>;
  createdBy: { id: string; name: string };
  createdAt: Date;
}

export function serializeTransfer(t: TransferRecord) {
  return {
    id: t.id,
    number: t.number,
    fromLocationId: t.fromLocationId,
    toLocationId: t.toLocationId,
    status: t.status,
    lines: t.lines.map((line) => ({
      itemId: line.itemId,
      itemName: line.item.name,
      sentQty: decimalToQty(line.sentQty),
      ...(line.receivedQty !== null
        ? { receivedQty: decimalToQty(line.receivedQty) }
        : {}),
    })),
    createdBy: {
      id: t.createdBy.id,
      name: t.createdBy.name,
    },
    createdAt: t.createdAt.toISOString(),
  };
}
