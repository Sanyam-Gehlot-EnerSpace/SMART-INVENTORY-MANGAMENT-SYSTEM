import type { Prisma } from '@prisma/client';
import {
  computeStockHealth,
  decimalToMoney,
  decimalToQty,
  type StockHealth,
} from '../../lib/serializers.js';
import type { AuthUser } from '../../lib/types.js';
import { hasPermission } from '../../middleware/permission.js';

export interface ItemRecord {
  id: string;
  sku: string;
  name: string;
  barcode: string | null;
  categoryId: string;
  brandId: string | null;
  unitId: string;
  imageUrl: string | null;
  costPrice: Prisma.Decimal | null;
  sellingPrice: Prisma.Decimal | null;
  archived: boolean;
}

export interface SerializedItem {
  id: string;
  sku: string;
  name: string;
  barcode?: string;
  categoryId: string;
  brandId?: string;
  unitId: string;
  imageUrl?: string;
  costPrice?: string;
  sellingPrice?: string;
  archived: boolean;
}

export interface SerializedStockLevel {
  itemId: string;
  itemName: string;
  sku: string;
  locationId: string;
  locationName?: string;
  binId?: string;
  binCode?: string;
  imageUrl?: string;
  unitSymbol?: string;
  onHand: number;
  reserved: number;
  available: number;
  damaged: number;
  inTransit: number;
  reorderLevel?: number;
  health: StockHealth;
}

/**
 * Single authoritative item serializer. Strips costPrice unless the user has viewCost permission.
 */
export function serializeItem(item: ItemRecord, user: AuthUser): SerializedItem {
  const canViewCost = hasPermission(user, 'viewCost');

  return {
    id: item.id,
    sku: item.sku,
    name: item.name,
    ...(item.barcode ? { barcode: item.barcode } : {}),
    categoryId: item.categoryId,
    ...(item.brandId ? { brandId: item.brandId } : {}),
    unitId: item.unitId,
    ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
    ...(canViewCost && item.costPrice !== null
      ? { costPrice: decimalToMoney(item.costPrice) }
      : {}),
    ...(item.sellingPrice !== null
      ? { sellingPrice: decimalToMoney(item.sellingPrice) }
      : {}),
    archived: item.archived,
  };
}

export function serializeStockLevel(params: {
  item: { id: string; name: string; sku: string; imageUrl: string | null; unitSymbol?: string };
  location: { id: string; name: string };
  bin?: { id: string; code: string } | null;
  onHand: Prisma.Decimal | number;
  reserved: Prisma.Decimal | number;
  damaged: Prisma.Decimal | number;
  inTransit: number;
  reorderLevel?: number;
}): SerializedStockLevel {
  const onHand = decimalToQty(params.onHand);
  const reserved = decimalToQty(params.reserved);
  const available = decimalToQty(onHand - reserved);
  const damaged = decimalToQty(params.damaged);
  const inTransit = decimalToQty(params.inTransit);

  return {
    itemId: params.item.id,
    itemName: params.item.name,
    sku: params.item.sku,
    locationId: params.location.id,
    locationName: params.location.name,
    ...(params.bin ? { binId: params.bin.id, binCode: params.bin.code } : {}),
    ...(params.item.imageUrl ? { imageUrl: params.item.imageUrl } : {}),
    ...(params.item.unitSymbol ? { unitSymbol: params.item.unitSymbol } : {}),
    onHand,
    reserved,
    available,
    damaged,
    inTransit,
    ...(params.reorderLevel !== undefined ? { reorderLevel: params.reorderLevel } : {}),
    health: computeStockHealth(available, params.reorderLevel),
  };
}

export function serializeReorderRule(rule: {
  locationId: string;
  min: Prisma.Decimal;
  max: Prisma.Decimal;
  reorderLevel: Prisma.Decimal;
}) {
  return {
    locationId: rule.locationId,
    min: decimalToQty(rule.min),
    max: decimalToQty(rule.max),
    reorderLevel: decimalToQty(rule.reorderLevel),
  };
}
