import type { LocationType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/db.js';

export async function listLocations(params: {
  skip: number;
  limit: number;
  q?: string;
  allowedLocationIds: string[] | null;
  activeOnly?: boolean;
}) {
  const query = params.q?.trim();
  const where: Prisma.LocationWhereInput = {
    ...(params.activeOnly ? { active: true } : {}),
    ...(params.allowedLocationIds !== null
      ? { id: { in: params.allowedLocationIds } }
      : {}),
    ...(query
      ? {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { code: { contains: query, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.location.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { name: 'asc' },
    }),
    prisma.location.count({ where }),
  ]);

  return { rows, total };
}

export async function findLocationById(id: string) {
  return prisma.location.findUnique({ where: { id } });
}

export async function findLocationByCode(code: string) {
  return prisma.location.findUnique({ where: { code } });
}

export async function createLocation(data: {
  name: string;
  code: string;
  type: LocationType;
  active: boolean;
  allowNegative: boolean;
}) {
  return prisma.location.create({ data });
}

export async function updateLocation(
  id: string,
  data: {
    name?: string;
    code?: string;
    type?: LocationType;
    active?: boolean;
    allowNegative?: boolean;
  },
) {
  return prisma.location.update({ where: { id }, data });
}

export async function listBins(params: {
  locationId: string;
  skip: number;
  limit: number;
  q?: string;
}) {
  const query = params.q?.trim();
  const where: Prisma.BinWhereInput = {
    locationId: params.locationId,
    ...(query ? { code: { contains: query, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.bin.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { code: 'asc' },
    }),
    prisma.bin.count({ where }),
  ]);

  return { rows, total };
}

export async function findBinByIdInLocation(id: string, locationId: string) {
  return prisma.bin.findFirst({ where: { id, locationId } });
}

export async function findBinByCodeInLocation(locationId: string, code: string) {
  return prisma.bin.findUnique({
    where: { locationId_code: { locationId, code } },
  });
}

export async function createBin(locationId: string, code: string) {
  return prisma.bin.create({ data: { locationId, code } });
}

export async function updateBin(id: string, code: string) {
  return prisma.bin.update({ where: { id }, data: { code } });
}

export async function listCategories(params: { skip: number; limit: number; q?: string }) {
  const query = params.q?.trim();
  const where: Prisma.CategoryWhereInput = query
    ? { name: { contains: query, mode: 'insensitive' } }
    : {};

  const [rows, total] = await prisma.$transaction([
    prisma.category.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { name: 'asc' },
    }),
    prisma.category.count({ where }),
  ]);

  return { rows, total };
}

export async function findCategoryById(id: string) {
  return prisma.category.findUnique({ where: { id } });
}

export async function createCategory(data: { name: string; parentId?: string | null }) {
  return prisma.category.create({
    data: {
      name: data.name,
      parentId: data.parentId ?? null,
    },
  });
}

export async function updateCategory(
  id: string,
  data: { name?: string; parentId?: string | null },
) {
  return prisma.category.update({
    where: { id },
    data,
  });
}

export async function listBrands(params: { skip: number; limit: number; q?: string }) {
  const query = params.q?.trim();
  const where: Prisma.BrandWhereInput = query
    ? { name: { contains: query, mode: 'insensitive' } }
    : {};

  const [rows, total] = await prisma.$transaction([
    prisma.brand.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { name: 'asc' },
    }),
    prisma.brand.count({ where }),
  ]);

  return { rows, total };
}

export async function findBrandById(id: string) {
  return prisma.brand.findUnique({ where: { id } });
}

export async function findBrandByName(name: string) {
  return prisma.brand.findFirst({
    where: { name: { equals: name, mode: 'insensitive' } },
  });
}

export async function createBrand(name: string) {
  return prisma.brand.create({ data: { name } });
}

export async function updateBrand(id: string, name: string) {
  return prisma.brand.update({ where: { id }, data: { name } });
}

export async function listUnits(params: { skip: number; limit: number; q?: string }) {
  const query = params.q?.trim();
  const where: Prisma.UnitWhereInput = query
    ? {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { symbol: { contains: query, mode: 'insensitive' } },
        ],
      }
    : {};

  const [rows, total] = await prisma.$transaction([
    prisma.unit.findMany({
      where,
      skip: params.skip,
      take: params.limit,
      orderBy: { name: 'asc' },
    }),
    prisma.unit.count({ where }),
  ]);

  return { rows, total };
}

export async function findUnitById(id: string) {
  return prisma.unit.findUnique({ where: { id } });
}

export async function findUnitBySymbol(symbol: string) {
  return prisma.unit.findFirst({
    where: { symbol: { equals: symbol, mode: 'insensitive' } },
  });
}

export async function createUnit(data: { name: string; symbol: string }) {
  return prisma.unit.create({ data });
}

export async function updateUnit(id: string, data: { name?: string; symbol?: string }) {
  return prisma.unit.update({ where: { id }, data });
}
