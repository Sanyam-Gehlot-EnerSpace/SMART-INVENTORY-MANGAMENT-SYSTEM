import { decimalToMoney, decimalToQty } from '../../lib/serializers.js';
import {
  serializeStockLevel,
  type SerializedStockLevel,
} from '../items/serializer.js';
import * as repo from './repo.js';

function utcDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function getDashboardSummary(locationId?: string) {
  const today = new Date();
  const days = 7;
  const startUtc = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1)),
  );

  const data = await repo.getDashboardData({
    locationId,
    sinceDate: startUtc,
  });

  const reorderByKey = new Map<string, number>();
  for (const rule of data.reorderRules) {
    reorderByKey.set(`${rule.itemId}:${rule.locationId}`, decimalToQty(rule.reorderLevel));
  }

  const inTransitByKey = new Map<string, number>();
  for (const line of data.inTransitLines) {
    const key = `${line.itemId}:${line.transfer.toLocationId}`;
    inTransitByKey.set(
      key,
      decimalToQty((inTransitByKey.get(key) ?? 0) + decimalToQty(line.sentQty)),
    );
  }

  let stockValueTotal = 0;
  let healthy = 0;
  let low = 0;
  let out = 0;
  const distinctSkusAtLocation = new Set<string>();
  const lowOrOutLevels: SerializedStockLevel[] = [];

  for (const b of data.balances) {
    const onHand = decimalToQty(b.onHand);
    if (b.item.costPrice !== null && onHand > 0) {
      stockValueTotal += onHand * Number(b.item.costPrice.toString());
    }
    if (!b.item.archived) {
      distinctSkusAtLocation.add(b.itemId);
    }

    const pairKey = `${b.itemId}:${b.locationId}`;
    const level = serializeStockLevel({
      item: {
        id: b.item.id,
        name: b.item.name,
        sku: b.item.sku,
        imageUrl: b.item.imageUrl,
        unitSymbol: b.item.unit.symbol,
      },
      location: b.location,
      bin: b.bin,
      onHand: b.onHand,
      reserved: b.reserved,
      damaged: b.damaged,
      inTransit: inTransitByKey.get(pairKey) ?? 0,
      reorderLevel: reorderByKey.get(pairKey),
    });

    if (level.health === 'HEALTHY') {
      healthy += 1;
    } else if (level.health === 'LOW') {
      low += 1;
      lowOrOutLevels.push(level);
    } else {
      out += 1;
      lowOrOutLevels.push(level);
    }
  }

  lowOrOutLevels.sort((a, b) => a.available - b.available);

  // Build 7-day movement series
  const dayBuckets = new Map<string, { date: string; inQty: number; outQty: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(startUtc.getTime() + i * 24 * 60 * 60 * 1000);
    const key = utcDateKey(d);
    dayBuckets.set(key, { date: key, inQty: 0, outQty: 0 });
  }

  for (const m of data.recentMovements) {
    const key = utcDateKey(m.createdAt);
    const bucket = dayBuckets.get(key);
    if (!bucket) {
      continue;
    }
    const qty = decimalToQty(m.qty);
    if (qty >= 0) {
      bucket.inQty = decimalToQty(bucket.inQty + qty);
    } else {
      bucket.outQty = decimalToQty(bucket.outQty + Math.abs(qty));
    }
  }

  return {
    stockValue: decimalToMoney(stockValueTotal),
    skuCount: locationId ? distinctSkusAtLocation.size : data.activeSkuCount,
    health: { healthy, low, out },
    pendingApprovals: data.pendingApprovals,
    movementsByDay: [...dayBuckets.values()],
    lowStock: lowOrOutLevels.slice(0, 10),
  };
}
