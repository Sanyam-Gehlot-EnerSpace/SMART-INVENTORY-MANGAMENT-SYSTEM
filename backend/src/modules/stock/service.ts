import type { MovementType, Prisma } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { decimalToQty, type StockHealth } from '../../lib/serializers.js';
import {
  assertNonEmptyString,
  assertOptionalString,
  assertQuantity,
  assertStockLines,
  assertUuid,
} from '../../lib/validators.js';
import type { AuthUser } from '../../lib/types.js';
import { getAllowedLocationIds } from '../../middleware/location-scope.js';
import {
  serializeStockLevel,
  type SerializedStockLevel,
} from '../items/serializer.js';
import type { ActorMeta } from '../master-data/service.js';
import * as repo from './repo.js';
import { serializeMovement, type SerializedMovement } from './serializer.js';

export interface PostMovementLine {
  type: MovementType;
  itemId: string;
  locationId: string;
  binId?: string | null;
  /** Signed quantity written to the ledger (`stock_movements.qty`). */
  qty: number;
  /** Net change to `stock_balances.on_hand` (defaults to `qty`). */
  onHandDelta?: number;
  /** Net change to `stock_balances.reserved` (defaults to `0`). */
  reservedDelta?: number;
  /** Net change to `stock_balances.damaged` (defaults to `0`). */
  damagedDelta?: number;
  reasonCode?: string | null;
  note?: string | null;
  approvedById?: string | null;
  reversalOfId?: string | null;
  referenceType?: string | null;
  referenceId?: string | null;
}

interface LockedBalanceRow {
  id: string;
  on_hand: Prisma.Decimal;
  reserved: Prisma.Decimal;
  damaged: Prisma.Decimal;
}

function targetKey(itemId: string, locationId: string, binId: string | null): string {
  return `${itemId}:${locationId}:${binId ?? ''}`;
}

async function ensureAndLockBalance(
  tx: Prisma.TransactionClient,
  itemId: string,
  locationId: string,
  binId: string | null,
): Promise<LockedBalanceRow> {
  if (binId === null) {
    await tx.$executeRaw`
      INSERT INTO stock_balances (id, item_id, location_id, bin_id, on_hand, reserved, damaged, created_at, updated_at)
      VALUES (gen_random_uuid(), ${itemId}::uuid, ${locationId}::uuid, NULL, 0, 0, 0, NOW(), NOW())
      ON CONFLICT (item_id, location_id, bin_id) DO NOTHING
    `;
  } else {
    await tx.$executeRaw`
      INSERT INTO stock_balances (id, item_id, location_id, bin_id, on_hand, reserved, damaged, created_at, updated_at)
      VALUES (gen_random_uuid(), ${itemId}::uuid, ${locationId}::uuid, ${binId}::uuid, 0, 0, 0, NOW(), NOW())
      ON CONFLICT (item_id, location_id, bin_id) DO NOTHING
    `;
  }

  const rows = await tx.$queryRaw<LockedBalanceRow[]>`
    SELECT id, on_hand, reserved, damaged
    FROM stock_balances
    WHERE item_id = ${itemId}::uuid
      AND location_id = ${locationId}::uuid
      AND bin_id IS NOT DISTINCT FROM ${binId}::uuid
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw new Error('Failed to lock stock balance row');
  }
  return rows[0]!;
}

/**
 * Single authoritative stock movement engine.
 * Runs inside a DB transaction: locks balances in fixed order via SELECT ... FOR UPDATE,
 * checks negative stock, inserts immutable ledger rows, updates balances, logs audit,
 * and checks low-stock reorder rules.
 */
export async function postMovement(
  tx: Prisma.TransactionClient,
  lines: PostMovementLine[],
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement[]> {
  if (lines.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'At least one movement line is required');
  }

  const itemIds = [...new Set(lines.map((l) => l.itemId))];
  const locationIds = [...new Set(lines.map((l) => l.locationId))];
  const binIds = [
    ...new Set(lines.map((l) => l.binId).filter((b): b is string => Boolean(b))),
  ];

  const [items, locations, bins] = await Promise.all([
    tx.item.findMany({ where: { id: { in: itemIds } }, select: { id: true, name: true } }),
    tx.location.findMany({
      where: { id: { in: locationIds } },
      select: { id: true, name: true, active: true, allowNegative: true },
    }),
    binIds.length > 0
      ? tx.bin.findMany({ where: { id: { in: binIds } }, select: { id: true, locationId: true } })
      : Promise.resolve([]),
  ]);

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const locationMap = new Map(locations.map((l) => [l.id, l]));
  const binMap = new Map(bins.map((b) => [b.id, b]));

  for (const line of lines) {
    if (!itemMap.has(line.itemId)) {
      throw new AppError(404, 'NOT_FOUND', 'Item not found');
    }
    const loc = locationMap.get(line.locationId);
    if (!loc) {
      throw new AppError(404, 'NOT_FOUND', 'Location not found');
    }
    if (!loc.active) {
      throw new AppError(409, 'INVALID_STATE', 'Location is inactive');
    }
    if (line.binId) {
      const bin = binMap.get(line.binId);
      if (!bin || bin.locationId !== line.locationId) {
        throw new AppError(409, 'INVALID_STATE', 'Bin does not belong to this location');
      }
    }
  }

  // Group deltas by balance key and lock in deterministic sorted order to prevent deadlocks.
  const targetsByKey = new Map<
    string,
    {
      itemId: string;
      locationId: string;
      binId: string | null;
      onHandDelta: number;
      reservedDelta: number;
      damagedDelta: number;
    }
  >();

  for (const line of lines) {
    const binId = line.binId ?? null;
    const key = targetKey(line.itemId, line.locationId, binId);
    const existing = targetsByKey.get(key) ?? {
      itemId: line.itemId,
      locationId: line.locationId,
      binId,
      onHandDelta: 0,
      reservedDelta: 0,
      damagedDelta: 0,
    };
    existing.onHandDelta = decimalToQty(
      existing.onHandDelta + (line.onHandDelta ?? line.qty),
    );
    existing.reservedDelta = decimalToQty(
      existing.reservedDelta + (line.reservedDelta ?? 0),
    );
    existing.damagedDelta = decimalToQty(
      existing.damagedDelta + (line.damagedDelta ?? 0),
    );
    targetsByKey.set(key, existing);
  }

  const sortedKeys = [...targetsByKey.keys()].sort();
  const lockedByKey = new Map<
    string,
    {
      balanceId: string;
      prevOnHand: number;
      prevReserved: number;
      prevDamaged: number;
      nextOnHand: number;
      nextReserved: number;
      nextDamaged: number;
    }
  >();

  for (const key of sortedKeys) {
    const target = targetsByKey.get(key)!;
    const locked = await ensureAndLockBalance(
      tx,
      target.itemId,
      target.locationId,
      target.binId,
    );

    const prevOnHand = decimalToQty(locked.on_hand);
    const prevReserved = decimalToQty(locked.reserved);
    const prevDamaged = decimalToQty(locked.damaged);

    const nextOnHand = decimalToQty(prevOnHand + target.onHandDelta);
    const nextReserved = decimalToQty(prevReserved + target.reservedDelta);
    const nextDamaged = decimalToQty(prevDamaged + target.damagedDelta);
    const nextAvailable = decimalToQty(nextOnHand - nextReserved);

    const loc = locationMap.get(target.locationId)!;
    if (!loc.allowNegative) {
      if ((target.onHandDelta < 0 || target.reservedDelta > 0) && nextAvailable < 0) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          'Available stock is insufficient for this operation',
        );
      }
      if (target.onHandDelta < 0 && nextOnHand < 0) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          'Available stock is insufficient for this operation',
        );
      }
    }

    if (nextReserved < 0 || nextDamaged < 0) {
      throw new AppError(
        409,
        'INSUFFICIENT_STOCK',
        'Reserved or damaged stock cannot become negative',
      );
    }

    lockedByKey.set(key, {
      balanceId: locked.id,
      prevOnHand,
      prevReserved,
      prevDamaged,
      nextOnHand,
      nextReserved,
      nextDamaged,
    });
  }

  // Insert immutable ledger rows
  const createdMovements: SerializedMovement[] = [];
  for (const line of lines) {
    const created = await tx.stockMovement.create({
      data: {
        type: line.type,
        itemId: line.itemId,
        locationId: line.locationId,
        binId: line.binId ?? null,
        qty: decimalToQty(line.qty),
        reasonCode: line.reasonCode ?? null,
        note: line.note ?? null,
        userId: actor.id,
        approvedById: line.approvedById ?? null,
        reversalOfId: line.reversalOfId ?? null,
        referenceType: line.referenceType ?? null,
        referenceId: line.referenceId ?? null,
      },
      include: {
        item: { select: { name: true } },
        user: { select: { name: true } },
      },
    });
    createdMovements.push(serializeMovement(created));
  }

  // Update locked stock balances
  for (const key of sortedKeys) {
    const state = lockedByKey.get(key)!;
    await tx.stockBalance.update({
      where: { id: state.balanceId },
      data: {
        onHand: state.nextOnHand,
        reserved: state.nextReserved,
        damaged: state.nextDamaged,
      },
    });
  }

  // Audit log
  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'STOCK_MOVEMENT_POSTED',
    entity: 'stock_movement',
    entityId: createdMovements[0]?.id ?? null,
    old: sortedKeys.map((k) => {
      const s = lockedByKey.get(k)!;
      return {
        key: k,
        onHand: s.prevOnHand,
        reserved: s.prevReserved,
        damaged: s.prevDamaged,
      };
    }),
    new: {
      movements: createdMovements.map((m) => ({
        id: m.id,
        type: m.type,
        itemId: m.itemId,
        locationId: m.locationId,
        binId: m.binId,
        qty: m.qty,
      })),
    },
    device: actor.device,
    ip: actor.ip,
  });

  // Low-stock check across affected (itemId, locationId) pairs
  await evaluateLowStockAlerts(
    tx,
    lines.map((line) => ({ itemId: line.itemId, locationId: line.locationId })),
  );

  return createdMovements;
}

export async function evaluateLowStockAlerts(
  tx: Prisma.TransactionClient,
  pairs: Array<{ itemId: string; locationId: string }>,
): Promise<void> {
  if (pairs.length === 0) {
    return;
  }

  const itemLocationPairs = new Map<string, { itemId: string; locationId: string }>();
  for (const p of pairs) {
    itemLocationPairs.set(`${p.itemId}:${p.locationId}`, {
      itemId: p.itemId,
      locationId: p.locationId,
    });
  }

  const pairList = [...itemLocationPairs.values()];
  const rules = await tx.reorderRule.findMany({
    where: {
      OR: pairList.map((p) => ({ itemId: p.itemId, locationId: p.locationId })),
    },
  });

  if (rules.length === 0) {
    return;
  }

  const [admins, locationStaffLinks, itemRows, locRows] = await Promise.all([
    tx.user.findMany({
      where: { role: 'ADMIN', status: 'ACTIVE' },
      select: { id: true },
    }),
    tx.userLocation.findMany({
      where: {
        locationId: { in: [...new Set(rules.map((r) => r.locationId))] },
        user: { role: 'STAFF', status: 'ACTIVE' },
      },
      select: { locationId: true, userId: true },
    }),
    tx.item.findMany({
      where: { id: { in: [...new Set(rules.map((r) => r.itemId))] } },
      select: { id: true, name: true },
    }),
    tx.location.findMany({
      where: { id: { in: [...new Set(rules.map((r) => r.locationId))] } },
      select: { id: true, name: true },
    }),
  ]);

  const itemMap = new Map(itemRows.map((it) => [it.id, it]));
  const locationMap = new Map(locRows.map((loc) => [loc.id, loc]));
  const staffIdsByLocation = new Map<string, string[]>();
  for (const link of locationStaffLinks) {
    const list = staffIdsByLocation.get(link.locationId) ?? [];
    list.push(link.userId);
    staffIdsByLocation.set(link.locationId, list);
  }

  for (const rule of rules) {
    const balances = await tx.stockBalance.findMany({
      where: { itemId: rule.itemId, locationId: rule.locationId },
      select: { onHand: true, reserved: true },
    });

    const totalAvailable = balances.reduce(
      (acc, b) => decimalToQty(acc + decimalToQty(b.onHand) - decimalToQty(b.reserved)),
      0,
    );

    const recipientIds = [
      ...new Set([
        ...admins.map((a) => a.id),
        ...(staffIdsByLocation.get(rule.locationId) ?? []),
      ]),
    ];

    if (totalAvailable <= decimalToQty(rule.reorderLevel) && recipientIds.length > 0) {
      const item = itemMap.get(rule.itemId);
      const loc = locationMap.get(rule.locationId);
      if (!item || !loc) continue;
      const body = `${item.name} is below reorder level at ${loc.name}`;

      const existingUnread = await tx.notification.findMany({
        where: {
          type: 'LOW_STOCK',
          refId: rule.itemId,
          body,
          read: false,
          userId: { in: recipientIds },
        },
        select: { userId: true },
      });
      const alreadyNotified = new Set(existingUnread.map((n) => n.userId));
      const toNotify = recipientIds.filter((userId) => !alreadyNotified.has(userId));

      if (toNotify.length > 0) {
        await tx.notification.createMany({
          data: toNotify.map((userId) => ({
            userId,
            type: 'LOW_STOCK',
            title: 'Low stock alert',
            body,
            refType: 'ITEM',
            refId: rule.itemId,
            read: false,
          })),
        });
      }
    }
  }
}

export async function listStock(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    locationId?: string;
    itemId?: string;
    categoryId?: string;
    health?: StockHealth;
  },
  user: AuthUser,
) {
  const allowedLocationIds = getAllowedLocationIds(user);

  if (allowedLocationIds !== null) {
    if (allowedLocationIds.length === 0) {
      return { data: [], meta: { page: params.page, limit: params.limit, total: 0 } };
    }
    if (params.locationId && !allowedLocationIds.includes(params.locationId)) {
      return { data: [], meta: { page: params.page, limit: params.limit, total: 0 } };
    }
  }

  const query = params.q?.trim();
  const where: Prisma.StockBalanceWhereInput = {
    ...(params.locationId
      ? { locationId: params.locationId }
      : allowedLocationIds !== null
        ? { locationId: { in: allowedLocationIds } }
        : {}),
    ...(params.itemId ? { itemId: params.itemId } : {}),
    ...(params.categoryId || query
      ? {
          item: {
            ...(params.categoryId ? { categoryId: params.categoryId } : {}),
            ...(query
              ? {
                  OR: [
                    { name: { contains: query, mode: 'insensitive' } },
                    { sku: { contains: query, mode: 'insensitive' } },
                    { barcode: { contains: query, mode: 'insensitive' } },
                  ],
                }
              : {}),
          },
        }
      : {}),
  };

  // When filtering by computed health, evaluate all matching balances before paginating.
  const fetchAllForHealthFilter = params.health !== undefined;
  const { rows, total } = await repo.listStockBalances({
    where,
    ...(fetchAllForHealthFilter ? {} : { skip: params.skip, take: params.limit }),
  });

  const itemIds = [...new Set(rows.map((r) => r.itemId))];
  const locationIds = [...new Set(rows.map((r) => r.locationId))];
  const { reorderRules, inTransitLines } = await repo.findReorderRulesAndInTransit({
    itemIds,
    locationIds,
  });

  const reorderByKey = new Map<string, number>();
  for (const rule of reorderRules) {
    reorderByKey.set(`${rule.itemId}:${rule.locationId}`, decimalToQty(rule.reorderLevel));
  }

  const inTransitByKey = new Map<string, number>();
  for (const line of inTransitLines) {
    const key = `${line.itemId}:${line.transfer.toLocationId}`;
    inTransitByKey.set(
      key,
      decimalToQty((inTransitByKey.get(key) ?? 0) + decimalToQty(line.sentQty)),
    );
  }

  const levels: SerializedStockLevel[] = rows.map((row) => {
    const pairKey = `${row.itemId}:${row.locationId}`;
    return serializeStockLevel({
      item: {
        id: row.item.id,
        name: row.item.name,
        sku: row.item.sku,
        imageUrl: row.item.imageUrl,
        unitSymbol: row.item.unit.symbol,
      },
      location: row.location,
      bin: row.bin,
      onHand: row.onHand,
      reserved: row.reserved,
      damaged: row.damaged,
      inTransit: inTransitByKey.get(pairKey) ?? 0,
      reorderLevel: reorderByKey.get(pairKey),
    });
  });

  if (params.health !== undefined) {
    const filtered = levels.filter((level) => level.health === params.health);
    const paged = filtered.slice(params.skip, params.skip + params.limit);
    return {
      data: paged,
      meta: { page: params.page, limit: params.limit, total: filtered.length },
    };
  }

  return {
    data: levels,
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function listMovements(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    itemId?: string;
    locationId?: string;
    type?: MovementType;
    from?: string;
    to?: string;
  },
  user: AuthUser,
) {
  const allowedLocationIds = getAllowedLocationIds(user);

  if (allowedLocationIds !== null) {
    if (allowedLocationIds.length === 0) {
      return { data: [], meta: { page: params.page, limit: params.limit, total: 0 } };
    }
    if (params.locationId && !allowedLocationIds.includes(params.locationId)) {
      return { data: [], meta: { page: params.page, limit: params.limit, total: 0 } };
    }
  }

  const query = params.q?.trim();
  const where: Prisma.StockMovementWhereInput = {
    ...(user.role === 'STAFF' ? { userId: user.id } : {}),
    ...(params.locationId
      ? { locationId: params.locationId }
      : allowedLocationIds !== null
        ? { locationId: { in: allowedLocationIds } }
        : {}),
    ...(params.itemId ? { itemId: params.itemId } : {}),
    ...(params.type ? { type: params.type } : {}),
    ...(params.from || params.to
      ? {
          createdAt: {
            ...(params.from ? { gte: new Date(params.from) } : {}),
            ...(params.to ? { lte: new Date(params.to) } : {}),
          },
        }
      : {}),
    ...(query
      ? {
          OR: [
            { note: { contains: query, mode: 'insensitive' } },
            { reasonCode: { contains: query, mode: 'insensitive' } },
            { item: { name: { contains: query, mode: 'insensitive' } } },
            { item: { sku: { contains: query, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const { rows, total } = await repo.listMovements({
    where,
    skip: params.skip,
    limit: params.limit,
  });

  return {
    data: rows.map(serializeMovement),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function postOpeningStock(
  tx: Prisma.TransactionClient,
  input: {
    locationId: string;
    lines: Array<{ itemId: string; qty: number; binId?: string }>;
  },
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement[]> {
  const locationId = assertUuid(input.locationId, 'locationId');
  const lines = assertStockLines(input.lines);

  const seenItemIds = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (seenItemIds.has(line.itemId)) {
      throw new AppError(
        409,
        'INVALID_STATE',
        'Duplicate item in opening stock submission. Submit one opening line per item and use Stock Adjustment for further changes.',
        [
          {
            field: `lines.${i}.itemId`,
            message: 'Duplicate item in opening stock; use Adjustment for additional quantities',
          },
        ],
      );
    }
    seenItemIds.add(line.itemId);

    const existing = await repo.findExistingOpeningMovement(tx, {
      itemId: line.itemId,
      locationId,
    });
    if (existing) {
      throw new AppError(
        409,
        'INVALID_STATE',
        'Opening stock has already been posted for this item and location. Use Stock Adjustment instead.',
        [
          {
            field: `lines.${i}.itemId`,
            message: 'Opening stock already posted; use Stock Adjustment instead',
          },
        ],
      );
    }
  }

  return postMovement(
    tx,
    lines.map((line) => ({
      type: 'OPENING',
      itemId: line.itemId,
      locationId,
      binId: line.binId ?? null,
      qty: line.qty,
      reasonCode: 'OPENING_BALANCE',
      approvedById: actor.id,
    })),
    actor,
  );
}

export async function postStockIn(
  tx: Prisma.TransactionClient,
  input: {
    locationId: string;
    lines: Array<{ itemId: string; qty: number; binId?: string }>;
    note?: string;
  },
  user: AuthUser,
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement[]> {
  const locationId = assertUuid(input.locationId, 'locationId');
  const lines = assertStockLines(input.lines);
  const note = assertOptionalString(input.note, 'note', { maxLength: 1000 }) ?? null;

  const movements = await postMovement(
    tx,
    lines.map((line) => ({
      type: 'STOCK_IN',
      itemId: line.itemId,
      locationId,
      binId: line.binId ?? null,
      qty: line.qty,
      reasonCode: 'SUPPLIER_RECEIPT',
      note,
    })),
    actor,
  );

  // Staff stock receipt notifies active admins
  if (user.role === 'STAFF') {
    const [admins, location] = await Promise.all([
      tx.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { id: true },
      }),
      tx.location.findUnique({
        where: { id: locationId },
        select: { name: true },
      }),
    ]);

    if (admins.length > 0 && location) {
      await tx.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          type: 'MANUAL_RECEIPT',
          title: 'Manual stock receipt',
          body: `${user.name} received ${movements.length} line(s) at ${location.name}`,
          refType: 'MOVEMENT',
          refId: movements[0]?.id ?? null,
          read: false,
        })),
      });
    }
  }

  return movements;
}

export async function postStockOut(
  tx: Prisma.TransactionClient,
  input: {
    locationId: string;
    lines: Array<{ itemId: string; qty: number; binId?: string }>;
    purpose: 'SALE' | 'INTERNAL' | 'SAMPLE' | 'OTHER';
    reasonCode?: string;
    note?: string;
  },
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement[]> {
  const locationId = assertUuid(input.locationId, 'locationId');
  const lines = assertStockLines(input.lines);
  const trimmedReason = assertOptionalString(input.reasonCode, 'reasonCode', { maxLength: 64 });
  const note = assertOptionalString(input.note, 'note', { maxLength: 1000 }) ?? null;
  if (input.purpose === 'OTHER' && !trimmedReason) {
    throw new AppError(409, 'REASON_REQUIRED', 'reasonCode is required when purpose is OTHER', [
      { field: 'reasonCode', message: 'Required when purpose is OTHER' },
    ]);
  }

  return postMovement(
    tx,
    lines.map((line) => ({
      type: 'STOCK_OUT',
      itemId: line.itemId,
      locationId,
      binId: line.binId ?? null,
      qty: -Math.abs(line.qty),
      reasonCode: trimmedReason || input.purpose,
      note,
    })),
    actor,
  );
}

export async function postStockAdjustment(
  tx: Prisma.TransactionClient,
  input: {
    locationId: string;
    itemId: string;
    binId?: string;
    qtyDelta: number;
    reasonCode: string;
    note?: string;
  },
  user: AuthUser,
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement> {
  const locationId = assertUuid(input.locationId, 'locationId');
  const itemId = assertUuid(input.itemId, 'itemId');
  const binId = input.binId !== undefined ? assertUuid(input.binId, 'binId') : null;
  const qtyDelta = assertQuantity(input.qtyDelta, 'qtyDelta', { nonZero: true });
  const trimmedReason = assertNonEmptyString(input.reasonCode, 'reasonCode', { maxLength: 64 });
  const note = assertOptionalString(input.note, 'note', { maxLength: 1000 }) ?? null;

  if (
    user.role === 'STAFF' &&
    Math.abs(qtyDelta) > user.permissions.approvalLimitQty
  ) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Adjustment quantity exceeds your approvalLimitQty',
    );
  }

  const movements = await postMovement(
    tx,
    [
      {
        type: 'ADJUSTMENT',
        itemId,
        locationId,
        binId,
        qty: qtyDelta,
        reasonCode: trimmedReason,
        note,
        approvedById: user.id,
      },
    ],
    actor,
  );

  return movements[0]!;
}

export async function postBinMove(
  tx: Prisma.TransactionClient,
  input: {
    locationId: string;
    itemId: string;
    fromBinId: string;
    toBinId: string;
    qty: number;
  },
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement[]> {
  const locationId = assertUuid(input.locationId, 'locationId');
  const itemId = assertUuid(input.itemId, 'itemId');
  const fromBinId = assertUuid(input.fromBinId, 'fromBinId');
  const toBinId = assertUuid(input.toBinId, 'toBinId');
  const qty = assertQuantity(input.qty, 'qty', { positiveOnly: true });

  if (fromBinId === toBinId) {
    throw new AppError(409, 'INVALID_STATE', 'Source and destination bins must be different', [
      { field: 'toBinId', message: 'Destination bin must differ from source bin' },
    ]);
  }

  return postMovement(
    tx,
    [
      {
        type: 'BIN_MOVE',
        itemId,
        locationId,
        binId: fromBinId,
        qty: -qty,
        reasonCode: 'BIN_MOVE_OUT',
      },
      {
        type: 'BIN_MOVE',
        itemId,
        locationId,
        binId: toBinId,
        qty,
        reasonCode: 'BIN_MOVE_IN',
      },
    ],
    actor,
  );
}

export async function reverseMovement(
  tx: Prisma.TransactionClient,
  movementId: string,
  input: { note: string },
  actor: ActorMeta & { name: string },
): Promise<SerializedMovement> {
  const note = assertNonEmptyString(input.note, 'note', { maxLength: 1000 });
  const original = await tx.stockMovement.findUnique({
    where: { id: movementId },
  });

  if (!original) {
    throw new AppError(404, 'NOT_FOUND', 'Movement not found');
  }

  if (original.type === 'REVERSAL') {
    throw new AppError(409, 'INVALID_STATE', 'Cannot reverse a reversal movement');
  }

  const existingReversal = await repo.findReversalOfMovement(tx, movementId);
  if (existingReversal) {
    throw new AppError(409, 'INVALID_STATE', 'Movement has already been reversed');
  }

  const movements = await postMovement(
    tx,
    [
      {
        type: 'REVERSAL',
        itemId: original.itemId,
        locationId: original.locationId,
        binId: original.binId,
        qty: -decimalToQty(original.qty),
        reasonCode: original.reasonCode,
        note,
        approvedById: actor.id,
        reversalOfId: original.id,
      },
    ],
    actor,
  );

  return movements[0]!;
}
