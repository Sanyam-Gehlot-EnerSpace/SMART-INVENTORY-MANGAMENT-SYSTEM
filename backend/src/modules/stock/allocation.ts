import type { Prisma } from '@prisma/client';
import { AppError } from '../../lib/errors.js';
import { decimalToQty } from '../../lib/serializers.js';

interface BalanceRow {
  id: string;
  bin_id: string | null;
  on_hand: Prisma.Decimal;
  reserved: Prisma.Decimal;
}

export interface AllocationChunk {
  binId: string | null;
  qty: number;
}

/**
 * Resolves and locks `(itemId, locationId)` balances in deterministic order when a
 * location-level operation omits `binId`, allocating `qty` across available bins.
 */
export async function allocateLocationStock(
  tx: Prisma.TransactionClient,
  params: {
    itemId: string;
    locationId: string;
    binId?: string | null;
    qty: number;
    allowNegative: boolean;
  },
): Promise<AllocationChunk[]> {
  if (params.binId) {
    return [{ binId: params.binId, qty: params.qty }];
  }

  const rows = await tx.$queryRaw<BalanceRow[]>`
    SELECT id, bin_id, on_hand, reserved
    FROM stock_balances
    WHERE item_id = ${params.itemId}::uuid
      AND location_id = ${params.locationId}::uuid
    ORDER BY bin_id ASC NULLS FIRST
    FOR UPDATE
  `;

  let remaining = decimalToQty(params.qty);
  const chunks: AllocationChunk[] = [];

  for (const row of rows) {
    if (remaining <= 0) {
      break;
    }
    const available = decimalToQty(decimalToQty(row.on_hand) - decimalToQty(row.reserved));
    if (available <= 0) {
      continue;
    }
    const take = Math.min(available, remaining);
    chunks.push({ binId: row.bin_id, qty: decimalToQty(take) });
    remaining = decimalToQty(remaining - take);
  }

  if (remaining > 0) {
    if (!params.allowNegative) {
      throw new AppError(
        409,
        'INSUFFICIENT_STOCK',
        'Available stock is insufficient for this operation',
      );
    }
    chunks.push({ binId: null, qty: remaining });
  }

  return chunks;
}

export async function getLocationSystemQty(
  tx: Prisma.TransactionClient,
  params: { itemId: string; locationId: string; binId?: string | null },
): Promise<number> {
  const balances = await tx.stockBalance.findMany({
    where: {
      itemId: params.itemId,
      locationId: params.locationId,
      ...(params.binId ? { binId: params.binId } : {}),
    },
    select: { onHand: true },
  });
  return balances.reduce((acc, b) => decimalToQty(acc + decimalToQty(b.onHand)), 0);
}
