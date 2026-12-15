import crypto from 'node:crypto';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { decimalToQty, isPrismaUniqueConstraintError } from '../../lib/serializers.js';
import type { AuthUser } from '../../lib/types.js';
import { executeIdempotent } from '../../middleware/idempotency.js';
import { getAllowedLocationIds } from '../../middleware/location-scope.js';
import type { ActorMeta } from '../master-data/service.js';
import * as repo from './repo.js';
import {
  serializeItem,
  serializeReorderRule,
  serializeStockLevel,
  type SerializedStockLevel,
} from './serializer.js';

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

function parseMoneyString(value: string | undefined, field: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!MONEY_PATTERN.test(trimmed)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${field} format`, [
      { field, message: 'Must be a non-negative decimal string with up to 2 decimals' },
    ]);
  }
  return Number(trimmed).toFixed(2);
}

async function assertReferencesExist(params: {
  categoryId?: string;
  brandId?: string | null;
  unitId?: string;
}) {
  if (params.categoryId !== undefined && !(await repo.categoryExists(params.categoryId))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Category not found', [
      { field: 'categoryId', message: 'Category does not exist' },
    ]);
  }
  if (params.brandId !== undefined && params.brandId !== null && !(await repo.brandExists(params.brandId))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Brand not found', [
      { field: 'brandId', message: 'Brand does not exist' },
    ]);
  }
  if (params.unitId !== undefined && !(await repo.unitExists(params.unitId))) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unit not found', [
      { field: 'unitId', message: 'Unit does not exist' },
    ]);
  }
}

function mapItemUniqueError(err: unknown): never {
  if (isPrismaUniqueConstraintError(err)) {
    const target = err.meta?.target ?? [];
    if (target.includes('barcode')) {
      throw new AppError(409, 'DUPLICATE_BARCODE', 'An item with this barcode already exists', [
        { field: 'barcode', message: 'Barcode already exists' },
      ]);
    }
    if (target.includes('sku')) {
      throw new AppError(409, 'DUPLICATE_SKU', 'An item with this SKU already exists', [
        { field: 'sku', message: 'SKU already exists' },
      ]);
    }
  }
  throw err;
}

export async function listItems(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    categoryId?: string;
    archived?: boolean;
  },
  user: AuthUser,
) {
  const { rows, total } = await repo.listItems({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
    categoryId: params.categoryId,
    archived: params.archived,
  });

  return {
    data: rows.map((row) => serializeItem(row, user)),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function getItemById(id: string, user: AuthUser) {
  const item = await repo.findItemById(id);
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }
  return serializeItem(item, user);
}

export async function lookupItem(code: string, user: AuthUser) {
  const trimmed = code.trim();
  const item = await repo.findItemForLookup(trimmed);
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  const allowedLocationIds = getAllowedLocationIds(user);
  const { balances, reorderRules, inTransitLines } = await repo.findStockForItem(
    item.id,
    allowedLocationIds,
  );

  const reorderByLocation = new Map<string, number>();
  for (const rule of reorderRules) {
    reorderByLocation.set(rule.locationId, decimalToQty(rule.reorderLevel));
  }

  const inTransitByLocation = new Map<string, { qty: number; name: string }>();
  for (const line of inTransitLines) {
    const locId = line.transfer.toLocationId;
    const prev = inTransitByLocation.get(locId);
    const qty = decimalToQty(line.sentQty);
    inTransitByLocation.set(locId, {
      qty: decimalToQty((prev?.qty ?? 0) + qty),
      name: line.transfer.toLocation.name,
    });
  }

  const itemMeta = {
    id: item.id,
    name: item.name,
    sku: item.sku,
    imageUrl: item.imageUrl,
    unitSymbol: item.unit.symbol,
  };

  const seenLocations = new Set<string>();
  const stock: SerializedStockLevel[] = balances.map((balance) => {
    seenLocations.add(balance.locationId);
    return serializeStockLevel({
      item: itemMeta,
      location: balance.location,
      bin: balance.bin,
      onHand: balance.onHand,
      reserved: balance.reserved,
      damaged: balance.damaged,
      inTransit: inTransitByLocation.get(balance.locationId)?.qty ?? 0,
      reorderLevel: reorderByLocation.get(balance.locationId),
    });
  });

  // Include allowed locations that only have incoming in-transit stock and no balance row yet.
  for (const [locId, info] of inTransitByLocation.entries()) {
    if (!seenLocations.has(locId) && info.qty > 0) {
      stock.push(
        serializeStockLevel({
          item: itemMeta,
          location: { id: locId, name: info.name },
          bin: null,
          onHand: 0,
          reserved: 0,
          damaged: 0,
          inTransit: info.qty,
          reorderLevel: reorderByLocation.get(locId),
        }),
      );
    }
  }

  return {
    ...serializeItem(item, user),
    stock,
  };
}

export async function createItem(
  input: {
    sku: string;
    name: string;
    barcode?: string;
    categoryId: string;
    brandId?: string;
    unitId: string;
    imageUrl?: string;
    costPrice?: string;
    sellingPrice?: string;
  },
  user: AuthUser,
  actor: ActorMeta,
) {
  const sku = input.sku.trim();
  const barcode = input.barcode?.trim() ? input.barcode.trim() : null;
  const costPrice = parseMoneyString(input.costPrice, 'costPrice') ?? null;
  const sellingPrice = parseMoneyString(input.sellingPrice, 'sellingPrice') ?? null;

  await assertReferencesExist({
    categoryId: input.categoryId,
    brandId: input.brandId ?? null,
    unitId: input.unitId,
  });

  if (await repo.findItemBySku(sku)) {
    throw new AppError(409, 'DUPLICATE_SKU', 'An item with this SKU already exists', [
      { field: 'sku', message: 'SKU already exists' },
    ]);
  }

  if (barcode && (await repo.findItemByBarcode(barcode))) {
    throw new AppError(409, 'DUPLICATE_BARCODE', 'An item with this barcode already exists', [
      { field: 'barcode', message: 'Barcode already exists' },
    ]);
  }

  let created;
  try {
    created = await repo.createItem({
      sku,
      name: input.name.trim(),
      barcode,
      categoryId: input.categoryId,
      brandId: input.brandId ?? null,
      unitId: input.unitId,
      imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
      costPrice,
      sellingPrice,
    });
  } catch (err) {
    mapItemUniqueError(err);
  }

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'ITEM_CREATED',
    entity: 'item',
    entityId: created.id,
    new: { id: created.id, sku: created.sku, name: created.name, barcode: created.barcode },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeItem(created, user);
}

export async function updateItem(
  id: string,
  input: {
    sku?: string;
    name?: string;
    barcode?: string;
    categoryId?: string;
    brandId?: string;
    unitId?: string;
    imageUrl?: string;
    costPrice?: string;
    sellingPrice?: string;
    archived?: boolean;
  },
  user: AuthUser,
  actor: ActorMeta,
) {
  const existing = await repo.findItemById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  const sku = input.sku !== undefined ? input.sku.trim() : undefined;
  const trimmedBarcode = input.barcode !== undefined ? input.barcode.trim() : undefined;
  const barcode =
    trimmedBarcode !== undefined ? (trimmedBarcode.length > 0 ? trimmedBarcode : null) : undefined;
  const costPrice = parseMoneyString(input.costPrice, 'costPrice');
  const sellingPrice = parseMoneyString(input.sellingPrice, 'sellingPrice');

  await assertReferencesExist({
    categoryId: input.categoryId,
    brandId: input.brandId,
    unitId: input.unitId,
  });

  if (sku !== undefined && sku !== existing.sku) {
    const dupSku = await repo.findItemBySku(sku);
    if (dupSku && dupSku.id !== id) {
      throw new AppError(409, 'DUPLICATE_SKU', 'An item with this SKU already exists', [
        { field: 'sku', message: 'SKU already exists' },
      ]);
    }
  }

  if (barcode && barcode !== existing.barcode) {
    const dupBarcode = await repo.findItemByBarcode(barcode);
    if (dupBarcode && dupBarcode.id !== id) {
      throw new AppError(409, 'DUPLICATE_BARCODE', 'An item with this barcode already exists', [
        { field: 'barcode', message: 'Barcode already exists' },
      ]);
    }
  }

  let updated;
  try {
    updated = await repo.updateItem(id, {
      ...(sku !== undefined ? { sku } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(barcode !== undefined ? { barcode } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
      ...(input.unitId !== undefined ? { unitId: input.unitId } : {}),
      ...(input.imageUrl !== undefined
        ? { imageUrl: input.imageUrl.trim() || null }
        : {}),
      ...(costPrice !== undefined ? { costPrice } : {}),
      ...(sellingPrice !== undefined ? { sellingPrice } : {}),
      ...(input.archived !== undefined ? { archived: input.archived } : {}),
    });
  } catch (err) {
    mapItemUniqueError(err);
  }

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'ITEM_UPDATED',
    entity: 'item',
    entityId: id,
    old: { sku: existing.sku, name: existing.name, archived: existing.archived },
    new: { sku: updated.sku, name: updated.name, archived: updated.archived },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeItem(updated, user);
}

export async function setItemReorderRules(
  itemId: string,
  rules: Array<{ locationId: string; min: number; max: number; reorderLevel: number }>,
  actor: ActorMeta,
) {
  const item = await repo.findItemById(itemId);
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  // Deduplicate by locationId (last entry wins if repeated) and verify locations exist.
  const dedupedMap = new Map<
    string,
    { locationId: string; min: number; max: number; reorderLevel: number }
  >();
  for (const rule of rules) {
    dedupedMap.set(rule.locationId, rule);
  }
  const dedupedRules = [...dedupedMap.values()];

  const locationIds = dedupedRules.map((r) => r.locationId);
  const foundLocations = await repo.findLocationsByIds(locationIds);
  if (foundLocations.length !== locationIds.length) {
    throw new AppError(404, 'NOT_FOUND', 'One or more locations not found');
  }

  const saved = await repo.replaceReorderRules(itemId, dedupedRules);
  const serialized = saved.map(serializeReorderRule);

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'REORDER_RULES_UPDATED',
    entity: 'item',
    entityId: itemId,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });

  return serialized;
}

function buildEan13Barcode(): string {
  const randomDigits = String(crypto.randomInt(0, 1_000_000_0000)).padStart(10, '0');
  const body = `20${randomDigits}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body[i]!);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body}${check}`;
}

export async function generateItemBarcode(
  itemId: string,
  user: AuthUser,
  actor: ActorMeta,
  idem: { key: string; requestHash: string },
) {
  return executeIdempotent({
    userId: user.id,
    key: idem.key,
    requestHash: idem.requestHash,
    fn: async (tx) => {
      const existing = await tx.item.findUnique({ where: { id: itemId } });
      if (!existing) {
        throw new AppError(404, 'NOT_FOUND', 'Item not found');
      }
      if (existing.barcode) {
        throw new AppError(409, 'INVALID_STATE', 'Item already has a barcode assigned', [
          { field: 'barcode', message: 'Barcode is already set for this item' },
        ]);
      }

      let candidate = buildEan13Barcode();
      for (let attempt = 0; attempt < 5; attempt++) {
        const collision = await tx.item.findUnique({
          where: { barcode: candidate },
          select: { id: true },
        });
        if (!collision) break;
        candidate = buildEan13Barcode();
      }

      const updated = await tx.item.update({
        where: { id: itemId },
        data: { barcode: candidate },
      });

      await writeAuditLog(tx, {
        userId: actor.id,
        action: 'ITEM_BARCODE_GENERATED',
        entity: 'item',
        entityId: itemId,
        new: { barcode: candidate },
        device: actor.device,
        ip: actor.ip,
      });

      return {
        statusCode: 200,
        body: { data: serializeItem(updated, user) },
      };
    },
  });
}
