import { env } from '../../config/env.js';
import { decimalToMoney, decimalToQty } from '../../lib/serializers.js';
import {
  serializeStockLevel,
  type SerializedStockLevel,
} from '../items/serializer.js';
import * as repo from './repo.js';

function resolveTimeZone(candidate?: string): string {
  const tz = candidate?.trim() || env.companyTimezone || 'UTC';
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
    return tz;
  } catch {
    return 'UTC';
  }
}

export function formatDateInTimeZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getLastNDaysInTimeZone(now: Date, days: number, timeZone: string): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  // Walk backwards by 12h steps to collect the exact calendar days in `timeZone`
  // even across DST transitions, then take the latest `days` entries.
  for (let hoursBack = 0; seen.size < days + 2 && hoursBack <= days * 36; hoursBack += 12) {
    const d = new Date(now.getTime() - hoursBack * 60 * 60 * 1000);
    const key = formatDateInTimeZone(d, timeZone);
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys.sort().slice(-days);
}

export async function getDashboardSummary(locationId?: string, timeZoneOverride?: string) {
  const timeZone = resolveTimeZone(timeZoneOverride);
  const days = 7;
  const now = new Date();
  const dateKeys = getLastNDaysInTimeZone(now, days, timeZone);
  const sinceDate = new Date(now.getTime() - (days + 1) * 24 * 60 * 60 * 1000);

  const data = await repo.getDashboardData({
    locationId,
    sinceDate,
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

  const dayBuckets = new Map<string, { date: string; inQty: number; outQty: number }>();
  for (const key of dateKeys) {
    dayBuckets.set(key, { date: key, inQty: 0, outQty: 0 });
  }

  for (const m of data.recentMovements) {
    const key = formatDateInTimeZone(m.createdAt, timeZone);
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
