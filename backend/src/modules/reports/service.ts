import { computeStockHealth, decimalToQty } from '../../lib/serializers.js';
import type { AuthUser } from '../../lib/types.js';
import { getAllowedLocationIds } from '../../middleware/location-scope.js';
import * as repo from './repo.js';

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `${lines.join('\n')}\n`;
}

export async function exportStockCsv(
  params: { locationId?: string },
  user: AuthUser,
): Promise<string> {
  const allowedLocationIds = getAllowedLocationIds(user);
  if (allowedLocationIds !== null && allowedLocationIds.length === 0) {
    return toCsv(
      ['sku', 'itemName', 'location', 'onHand', 'reserved', 'available', 'damaged', 'health'],
      [],
    );
  }

  const { balances, reorderRules } = await repo.findStockForReport({
    locationIds: allowedLocationIds,
    locationId: params.locationId,
  });

  const reorderByKey = new Map<string, number>();
  for (const r of reorderRules) {
    reorderByKey.set(`${r.itemId}:${r.locationId}`, decimalToQty(r.reorderLevel));
  }

  const rows = balances.map((b) => {
    const onHand = decimalToQty(b.onHand);
    const reserved = decimalToQty(b.reserved);
    const available = decimalToQty(onHand - reserved);
    const damaged = decimalToQty(b.damaged);
    const reorderLevel = reorderByKey.get(`${b.itemId}:${b.locationId}`);
    const health = computeStockHealth(available, reorderLevel);

    return [
      b.item.sku,
      b.item.name,
      b.location.name,
      onHand,
      reserved,
      available,
      damaged,
      health,
    ];
  });

  return toCsv(
    ['sku', 'itemName', 'location', 'onHand', 'reserved', 'available', 'damaged', 'health'],
    rows,
  );
}

export async function exportMovementsCsv(
  params: { locationId?: string; from?: string; to?: string },
  user: AuthUser,
): Promise<string> {
  const allowedLocationIds = getAllowedLocationIds(user);
  if (allowedLocationIds !== null && allowedLocationIds.length === 0) {
    return toCsv(['id', 'type', 'sku', 'location', 'qty', 'userName', 'createdAt'], []);
  }

  const movements = await repo.findMovementsForReport({
    locationIds: allowedLocationIds,
    locationId: params.locationId,
    from: params.from,
    to: params.to,
  });

  const rows = movements.map((m) => [
    m.id,
    m.type,
    m.item.sku,
    m.location.name,
    decimalToQty(m.qty),
    m.user.name,
    m.createdAt.toISOString(),
  ]);

  return toCsv(['id', 'type', 'sku', 'location', 'qty', 'userName', 'createdAt'], rows);
}

export async function exportLowStockCsv(
  params: { locationId?: string },
  user: AuthUser,
): Promise<string> {
  const allowedLocationIds = getAllowedLocationIds(user);
  if (allowedLocationIds !== null && allowedLocationIds.length === 0) {
    return toCsv(['sku', 'itemName', 'location', 'available', 'reorderLevel', 'health'], []);
  }

  const { balances, reorderRules } = await repo.findStockForReport({
    locationIds: allowedLocationIds,
    locationId: params.locationId,
  });

  const reorderByKey = new Map<string, number>();
  for (const r of reorderRules) {
    reorderByKey.set(`${r.itemId}:${r.locationId}`, decimalToQty(r.reorderLevel));
  }

  const rows: Array<Array<string | number>> = [];
  for (const b of balances) {
    const onHand = decimalToQty(b.onHand);
    const reserved = decimalToQty(b.reserved);
    const available = decimalToQty(onHand - reserved);
    const reorderLevel = reorderByKey.get(`${b.itemId}:${b.locationId}`);
    const health = computeStockHealth(available, reorderLevel);

    if (health === 'LOW' || health === 'OUT') {
      rows.push([
        b.item.sku,
        b.item.name,
        b.location.name,
        available,
        reorderLevel ?? 0,
        health,
      ]);
    }
  }

  return toCsv(
    ['sku', 'itemName', 'location', 'available', 'reorderLevel', 'health'],
    rows,
  );
}
