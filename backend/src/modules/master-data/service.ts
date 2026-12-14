import type { LocationType } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../lib/types.js';
import { getAllowedLocationIds } from '../../middleware/location-scope.js';
import * as repo from './repo.js';

export interface ActorMeta {
  id: string;
  device?: string;
  ip?: string;
}

function serializeLocation(loc: {
  id: string;
  name: string;
  code: string;
  type: LocationType;
  active: boolean;
  allowNegative: boolean;
}) {
  return {
    id: loc.id,
    name: loc.name,
    code: loc.code,
    type: loc.type,
    active: loc.active,
    allowNegative: loc.allowNegative,
  };
}

function serializeBin(bin: { id: string; locationId: string; code: string }) {
  return {
    id: bin.id,
    locationId: bin.locationId,
    code: bin.code,
  };
}

function serializeCategory(cat: { id: string; name: string; parentId: string | null }) {
  return {
    id: cat.id,
    name: cat.name,
    ...(cat.parentId ? { parentId: cat.parentId } : {}),
  };
}

function serializeBrand(brand: { id: string; name: string }) {
  return {
    id: brand.id,
    name: brand.name,
  };
}

function serializeUnit(unit: { id: string; name: string; symbol: string }) {
  return {
    id: unit.id,
    name: unit.name,
    symbol: unit.symbol,
  };
}

export async function listLocations(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    purpose?: string;
  },
  user: AuthUser,
) {
  const isDestinationLookup = params.purpose === 'destination';
  const allowedLocationIds = isDestinationLookup ? null : getAllowedLocationIds(user);
  const { rows, total } = await repo.listLocations({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
    allowedLocationIds,
    activeOnly: isDestinationLookup,
  });

  return {
    data: rows.map(serializeLocation),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function createLocation(
  input: {
    name: string;
    code: string;
    type: LocationType;
    active?: boolean;
    allowNegative?: boolean;
  },
  actor: ActorMeta,
) {
  const code = input.code.trim();
  const existing = await repo.findLocationByCode(code);
  if (existing) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Location code already exists', [
      { field: 'code', message: 'Location code already exists' },
    ]);
  }

  const created = await repo.createLocation({
    name: input.name.trim(),
    code,
    type: input.type,
    active: input.active ?? true,
    allowNegative: input.allowNegative ?? false,
  });

  const serialized = serializeLocation(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'LOCATION_CREATED',
    entity: 'location',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function updateLocation(
  id: string,
  input: {
    name?: string;
    code?: string;
    type?: LocationType;
    active?: boolean;
    allowNegative?: boolean;
  },
  actor: ActorMeta,
) {
  const existing = await repo.findLocationById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Location not found');
  }

  const nextCode = input.code !== undefined ? input.code.trim() : undefined;
  if (nextCode !== undefined && nextCode !== existing.code) {
    const duplicate = await repo.findLocationByCode(nextCode);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Location code already exists', [
        { field: 'code', message: 'Location code already exists' },
      ]);
    }
  }

  const updated = await repo.updateLocation(id, {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(nextCode !== undefined ? { code: nextCode } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
    ...(input.allowNegative !== undefined ? { allowNegative: input.allowNegative } : {}),
  });

  const serialized = serializeLocation(updated);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'LOCATION_UPDATED',
    entity: 'location',
    entityId: id,
    old: serializeLocation(existing),
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function listBins(params: {
  locationId: string;
  page: number;
  limit: number;
  skip: number;
  q?: string;
}) {
  const location = await repo.findLocationById(params.locationId);
  if (!location) {
    throw new AppError(404, 'NOT_FOUND', 'Location not found');
  }

  const { rows, total } = await repo.listBins({
    locationId: params.locationId,
    skip: params.skip,
    limit: params.limit,
    q: params.q,
  });

  return {
    data: rows.map(serializeBin),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function createBin(
  locationId: string,
  input: { code: string },
  actor: ActorMeta,
) {
  const location = await repo.findLocationById(locationId);
  if (!location) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Location not found', [
      { field: 'id', message: 'Location does not exist' },
    ]);
  }

  const code = input.code.trim();
  const duplicate = await repo.findBinByCodeInLocation(locationId, code);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Bin code already exists in this location', [
      { field: 'code', message: 'Bin code already exists in this location' },
    ]);
  }

  const created = await repo.createBin(locationId, code);
  const serialized = serializeBin(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'BIN_CREATED',
    entity: 'bin',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function updateBin(
  locationId: string,
  binId: string,
  input: { code: string },
  actor: ActorMeta,
) {
  const existing = await repo.findBinByIdInLocation(binId, locationId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Bin not found');
  }

  const code = input.code.trim();
  if (code !== existing.code) {
    const duplicate = await repo.findBinByCodeInLocation(locationId, code);
    if (duplicate && duplicate.id !== binId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Bin code already exists in this location', [
        { field: 'code', message: 'Bin code already exists in this location' },
      ]);
    }
  }

  const updated = await repo.updateBin(binId, code);
  const serialized = serializeBin(updated);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'BIN_UPDATED',
    entity: 'bin',
    entityId: binId,
    old: serializeBin(existing),
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function listCategories(params: {
  page: number;
  limit: number;
  skip: number;
  q?: string;
}) {
  const { rows, total } = await repo.listCategories({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
  });
  return {
    data: rows.map(serializeCategory),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function createCategory(
  input: { name: string; parentId?: string },
  actor: ActorMeta,
) {
  if (input.parentId) {
    const parent = await repo.findCategoryById(input.parentId);
    if (!parent) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parent category not found', [
        { field: 'parentId', message: 'Parent category does not exist' },
      ]);
    }
  }

  const created = await repo.createCategory({
    name: input.name.trim(),
    parentId: input.parentId ?? null,
  });
  const serialized = serializeCategory(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'CATEGORY_CREATED',
    entity: 'category',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function updateCategory(
  id: string,
  input: { name?: string; parentId?: string | null },
  actor: ActorMeta,
) {
  const existing = await repo.findCategoryById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Category not found');
  }

  if (input.parentId !== undefined && input.parentId !== null) {
    if (input.parentId === id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Category cannot be its own parent', [
        { field: 'parentId', message: 'Cannot reference self' },
      ]);
    }
    const parent = await repo.findCategoryById(input.parentId);
    if (!parent) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parent category not found', [
        { field: 'parentId', message: 'Parent category does not exist' },
      ]);
    }
  }

  const updated = await repo.updateCategory(id, {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
  });
  const serialized = serializeCategory(updated);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'CATEGORY_UPDATED',
    entity: 'category',
    entityId: id,
    old: serializeCategory(existing),
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function listBrands(params: {
  page: number;
  limit: number;
  skip: number;
  q?: string;
}) {
  const { rows, total } = await repo.listBrands({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
  });
  return {
    data: rows.map(serializeBrand),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function createBrand(input: { name: string }, actor: ActorMeta) {
  const name = input.name.trim();
  const duplicate = await repo.findBrandByName(name);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Brand already exists', [
      { field: 'name', message: 'Brand already exists' },
    ]);
  }

  const created = await repo.createBrand(name);
  const serialized = serializeBrand(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'BRAND_CREATED',
    entity: 'brand',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function updateBrand(id: string, input: { name: string }, actor: ActorMeta) {
  const existing = await repo.findBrandById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Brand not found');
  }

  const name = input.name.trim();
  const duplicate = await repo.findBrandByName(name);
  if (duplicate && duplicate.id !== id) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Brand already exists', [
      { field: 'name', message: 'Brand already exists' },
    ]);
  }

  const updated = await repo.updateBrand(id, name);
  const serialized = serializeBrand(updated);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'BRAND_UPDATED',
    entity: 'brand',
    entityId: id,
    old: serializeBrand(existing),
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function listUnits(params: {
  page: number;
  limit: number;
  skip: number;
  q?: string;
}) {
  const { rows, total } = await repo.listUnits({
    skip: params.skip,
    limit: params.limit,
    q: params.q,
  });
  return {
    data: rows.map(serializeUnit),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function createUnit(
  input: { name: string; symbol: string },
  actor: ActorMeta,
) {
  const symbol = input.symbol.trim();
  const duplicate = await repo.findUnitBySymbol(symbol);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unit symbol already exists', [
      { field: 'symbol', message: 'Unit symbol already exists' },
    ]);
  }

  const created = await repo.createUnit({
    name: input.name.trim(),
    symbol,
  });
  const serialized = serializeUnit(created);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'UNIT_CREATED',
    entity: 'unit',
    entityId: created.id,
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}

export async function updateUnit(
  id: string,
  input: { name?: string; symbol?: string },
  actor: ActorMeta,
) {
  const existing = await repo.findUnitById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Unit not found');
  }

  const symbol = input.symbol !== undefined ? input.symbol.trim() : undefined;
  if (symbol !== undefined) {
    const duplicate = await repo.findUnitBySymbol(symbol);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Unit symbol already exists', [
        { field: 'symbol', message: 'Unit symbol already exists' },
      ]);
    }
  }

  const updated = await repo.updateUnit(id, {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(symbol !== undefined ? { symbol } : {}),
  });
  const serialized = serializeUnit(updated);
  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'UNIT_UPDATED',
    entity: 'unit',
    entityId: id,
    old: serializeUnit(existing),
    new: serialized,
    device: actor.device,
    ip: actor.ip,
  });
  return serialized;
}
