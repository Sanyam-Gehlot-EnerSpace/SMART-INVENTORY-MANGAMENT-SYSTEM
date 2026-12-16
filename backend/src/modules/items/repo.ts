import type { Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function listItems(params: {
  skip: number;
  limit: number;
  q?: string;
  categoryId?: string;
  archived?: boolean;
}) {
  const query = params.q?.trim();
  const where: Prisma.ItemWhereInput = {
    ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    ...(params.archived !== undefined ? { archived: params.archived } : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { sku: { contains: query, mode: 'insensitive' } },
            { barcode: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.item.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.item.count({ where }),
  ]);

  return { rows, total };
}

export async function findItemById(id: string) {
  return prisma.item.findUnique({ where: { id } });
}

export async function findItemBySku(sku: string) {
  return prisma.item.findUnique({ where: { sku } });
}

export async function findItemByBarcode(barcode: string) {
  return prisma.item.findUnique({ where: { barcode } });
}

export async function findItemForLookup(code: string) {
  return prisma.item.findFirst({
    where: {
      OR: [
        { barcode: code },
        { sku: { equals: code, mode: 'insensitive' } },
      ],
    },
    include: {
      unit: { select: { symbol: true } },
    },
  });
}

export async function findStockForItem(
  itemId: string,
  allowedLocationIds: string[] | null,
) {
  const locationFilter =
    allowedLocationIds !== null ? { locationId: { in: allowedLocationIds } } : {};

  const [balances, reorderRules, inTransitLines] = await prisma.$transaction([
    prisma.stockBalance.findMany({
      where: { itemId, ...locationFilter },
      include: {
        location: { select: { id: true, name: true } },
        bin: { select: { id: true, code: true } },
      },
      orderBy: [{ locationId: 'asc' }, { binId: 'asc' }],
    }),
    prisma.reorderRule.findMany({
      where: { itemId, ...locationFilter },
    }),
    prisma.transferLine.findMany({
      where: {
        itemId,
        transfer: {
          status: 'IN_TRANSIT',
          ...(allowedLocationIds !== null
            ? { toLocationId: { in: allowedLocationIds } }
            : {}),
        },
      },
      include: {
        transfer: {
          select: {
            toLocationId: true,
            toLocation: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ]);

  return { balances, reorderRules, inTransitLines };
}

export async function categoryExists(id: string): Promise<boolean> {
  const row = await prisma.category.findUnique({ where: { id }, select: { id: true } });
  return row !== null;
}

export async function brandExists(id: string): Promise<boolean> {
  const row = await prisma.brand.findUnique({ where: { id }, select: { id: true } });
  return row !== null;
}

export async function unitExists(id: string): Promise<boolean> {
  const row = await prisma.unit.findUnique({ where: { id }, select: { id: true } });
  return row !== null;
}

export async function findLocationsByIds(ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  return prisma.location.findMany({
    where: { id: { in: ids } },
    select: { id: true, active: true },
  });
}

export async function createItem(data: {
  sku: string;
  name: string;
  barcode: string | null;
  categoryId: string;
  brandId: string | null;
  unitId: string;
  imageUrl: string | null;
  costPrice: string | null;
  sellingPrice: string | null;
}) {
  return prisma.item.create({
    data: {
      sku: data.sku,
      name: data.name,
      barcode: data.barcode,
      categoryId: data.categoryId,
      brandId: data.brandId,
      unitId: data.unitId,
      imageUrl: data.imageUrl,
      costPrice: data.costPrice,
      sellingPrice: data.sellingPrice,
      archived: false,
    },
  });
}

export async function updateItem(
  id: string,
  data: {
    sku?: string;
    name?: string;
    barcode?: string | null;
    categoryId?: string;
    brandId?: string | null;
    unitId?: string;
    imageUrl?: string | null;
    costPrice?: string | null;
    sellingPrice?: string | null;
    archived?: boolean;
  },
) {
  return prisma.item.update({ where: { id }, data });
}

export async function replaceReorderRules(
  itemId: string,
  rules: Array<{ locationId: string; min: number; max: number; reorderLevel: number }>,
) {
  return prisma.$transaction(async (tx) => {
    await tx.reorderRule.deleteMany({ where: { itemId } });
    if (rules.length > 0) {
      await tx.reorderRule.createMany({
        data: rules.map((r) => ({
          itemId,
          locationId: r.locationId,
          min: r.min,
          max: r.max,
          reorderLevel: r.reorderLevel,
        })),
      });
    }
    return tx.reorderRule.findMany({
      where: { itemId },
      orderBy: { locationId: 'asc' },
    });
  });
}
