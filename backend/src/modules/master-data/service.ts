import type { LocationType } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { assertNonEmptyString, assertUuid } from '../../lib/validators.js';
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

const CODE_PATTERN = /^[A-Za-z0-9_-]+$/;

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
  const name = assertNonEmptyString(input.name, 'name', { maxLength: 120 });
  const code = assertNonEmptyString(input.code, 'code', {
    maxLength: 32,
    pattern: CODE_PATTERN,
    patternMessage: 'Code may contain letters, numbers, hyphens, and underscores only',
  });
  const existing = await repo.findLocationByCode(code);
  if (existing) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Location code already exists', [
      { field: 'code', message: 'Location code already exists' },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.location.create({
      data: {
        name,
        code,
        type: input.type,
        active: input.active ?? true,
        allowNegative: input.allowNegative ?? false,
      },
    });
    const serialized = serializeLocation(created);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'LOCATION_CREATED',
      entity: 'location',
      entityId: created.id,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });
    return serialized;
  });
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

  const nextName =
    input.name !== undefined
      ? assertNonEmptyString(input.name, 'name', { maxLength: 120 })
      : undefined;
  const nextCode =
    input.code !== undefined
      ? assertNonEmptyString(input.code, 'code', {
          maxLength: 32,
          pattern: CODE_PATTERN,
          patternMessage: 'Code may contain letters, numbers, hyphens, and underscores only',
        })
      : undefined;
  if (nextCode !== undefined && nextCode !== existing.code) {
    const duplicate = await repo.findLocationByCode(nextCode);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Location code already exists', [
        { field: 'code', message: 'Location code already exists' },
      ]);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.location.update({
      where: { id },
      data: {
        ...(nextName !== undefined ? { name: nextName } : {}),
        ...(nextCode !== undefined ? { code: nextCode } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.allowNegative !== undefined ? { allowNegative: input.allowNegative } : {}),
      },
    });
    const serialized = serializeLocation(updated);
    await writeAuditLog(tx, {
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
  });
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

  const code = assertNonEmptyString(input.code, 'code', {
    maxLength: 32,
    pattern: CODE_PATTERN,
    patternMessage: 'Bin code may contain letters, numbers, hyphens, and underscores only',
  });
  const duplicate = await repo.findBinByCodeInLocation(locationId, code);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Bin code already exists in this location', [
      { field: 'code', message: 'Bin code already exists in this location' },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.bin.create({ data: { locationId, code } });
    const serialized = serializeBin(created);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'BIN_CREATED',
      entity: 'bin',
      entityId: created.id,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });
    return serialized;
  });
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

  const code = assertNonEmptyString(input.code, 'code', {
    maxLength: 32,
    pattern: CODE_PATTERN,
    patternMessage: 'Bin code may contain letters, numbers, hyphens, and underscores only',
  });
  if (code !== existing.code) {
    const duplicate = await repo.findBinByCodeInLocation(locationId, code);
    if (duplicate && duplicate.id !== binId) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Bin code already exists in this location', [
        { field: 'code', message: 'Bin code already exists in this location' },
      ]);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.bin.update({ where: { id: binId }, data: { code } });
    const serialized = serializeBin(updated);
    await writeAuditLog(tx, {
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
  });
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
  const name = assertNonEmptyString(input.name, 'name', { maxLength: 120 });
  const parentId =
    input.parentId !== undefined ? assertUuid(input.parentId, 'parentId') : null;
  if (parentId) {
    const parent = await repo.findCategoryById(parentId);
    if (!parent) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parent category not found', [
        { field: 'parentId', message: 'Parent category does not exist' },
      ]);
    }
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.category.create({ data: { name, parentId } });
    const serialized = serializeCategory(created);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'CATEGORY_CREATED',
      entity: 'category',
      entityId: created.id,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });
    return serialized;
  });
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

  const name =
    input.name !== undefined
      ? assertNonEmptyString(input.name, 'name', { maxLength: 120 })
      : undefined;
  const parentId =
    input.parentId !== undefined
      ? input.parentId === null
        ? null
        : assertUuid(input.parentId, 'parentId')
      : undefined;

  if (parentId !== undefined && parentId !== null) {
    if (parentId === id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Category cannot be its own parent', [
        { field: 'parentId', message: 'Cannot reference self' },
      ]);
    }
    const parent = await repo.findCategoryById(parentId);
    if (!parent) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Parent category not found', [
        { field: 'parentId', message: 'Parent category does not exist' },
      ]);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.category.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(parentId !== undefined ? { parentId } : {}),
      },
    });
    const serialized = serializeCategory(updated);
    await writeAuditLog(tx, {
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
  });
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
  const name = assertNonEmptyString(input.name, 'name', { maxLength: 120 });
  const duplicate = await repo.findBrandByName(name);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Brand already exists', [
      { field: 'name', message: 'Brand already exists' },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.brand.create({ data: { name } });
    const serialized = serializeBrand(created);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'BRAND_CREATED',
      entity: 'brand',
      entityId: created.id,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });
    return serialized;
  });
}

export async function updateBrand(id: string, input: { name: string }, actor: ActorMeta) {
  const existing = await repo.findBrandById(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Brand not found');
  }

  const name = assertNonEmptyString(input.name, 'name', { maxLength: 120 });
  const duplicate = await repo.findBrandByName(name);
  if (duplicate && duplicate.id !== id) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Brand already exists', [
      { field: 'name', message: 'Brand already exists' },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.brand.update({ where: { id }, data: { name } });
    const serialized = serializeBrand(updated);
    await writeAuditLog(tx, {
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
  });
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
  const name = assertNonEmptyString(input.name, 'name', { maxLength: 60 });
  const symbol = assertNonEmptyString(input.symbol, 'symbol', { maxLength: 16 });
  const duplicate = await repo.findUnitBySymbol(symbol);
  if (duplicate) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Unit symbol already exists', [
      { field: 'symbol', message: 'Unit symbol already exists' },
    ]);
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.unit.create({ data: { name, symbol } });
    const serialized = serializeUnit(created);
    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'UNIT_CREATED',
      entity: 'unit',
      entityId: created.id,
      new: serialized,
      device: actor.device,
      ip: actor.ip,
    });
    return serialized;
  });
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

  const name =
    input.name !== undefined
      ? assertNonEmptyString(input.name, 'name', { maxLength: 60 })
      : undefined;
  const symbol =
    input.symbol !== undefined
      ? assertNonEmptyString(input.symbol, 'symbol', { maxLength: 16 })
      : undefined;
  if (symbol !== undefined) {
    const duplicate = await repo.findUnitBySymbol(symbol);
    if (duplicate && duplicate.id !== id) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Unit symbol already exists', [
        { field: 'symbol', message: 'Unit symbol already exists' },
      ]);
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.unit.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(symbol !== undefined ? { symbol } : {}),
      },
    });
    const serialized = serializeUnit(updated);
    await writeAuditLog(tx, {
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
  });
}
