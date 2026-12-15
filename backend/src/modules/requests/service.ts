import crypto from 'node:crypto';
import type { Prisma, RequestStatus, RequestType } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import { decimalToQty } from '../../lib/serializers.js';
import {
  assertNonEmptyString,
  assertOptionalString,
  assertQuantity,
  assertUrlList,
  assertUuid,
} from '../../lib/validators.js';
import type { AuthUser } from '../../lib/types.js';
import type { ActorMeta } from '../master-data/service.js';
import { getSettings } from '../settings/service.js';
import { allocateLocationStock, getLocationSystemQty } from '../stock/allocation.js';
import { postMovement } from '../stock/service.js';
import * as repo from './repo.js';
import { serializeRequest } from './serializer.js';

export interface NewItemDraftInput {
  name: string;
  categoryId: string;
  unitId: string;
  barcode?: string;
}

export interface RequestPayloadInput {
  type: RequestType;
  locationId: string;
  itemId?: string;
  binId?: string;
  qtyDelta?: number;
  reasonCode?: string;
  note?: string;
  photoUrls?: string[];
  newItem?: NewItemDraftInput;
}

function isDamageHoldType(type: RequestType): boolean {
  return type === 'DAMAGE' || type === 'EXPIRED';
}

async function notifyAdmins(
  tx: Prisma.TransactionClient,
  params: { type: 'REQUEST_PENDING'; title: string; body: string; refId: string },
) {
  const admins = await tx.user.findMany({
    where: { role: 'ADMIN', status: 'ACTIVE' },
    select: { id: true },
  });
  if (admins.length === 0) {
    return;
  }
  await tx.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: params.type,
      title: params.title,
      body: params.body,
      refType: 'REQUEST',
      refId: params.refId,
      read: false,
    })),
  });
}

async function validateRequestInput(
  tx: Prisma.TransactionClient,
  input: RequestPayloadInput,
  validationStatus: 400 | 409 = 400,
) {
  const validationCode = validationStatus === 400 ? 'VALIDATION_ERROR' : 'INVALID_STATE';
  const locationId = assertUuid(input.locationId, 'locationId');
  const binId = input.binId !== undefined ? assertUuid(input.binId, 'binId') : undefined;
  assertOptionalString(input.note, 'note', { maxLength: 1000 });
  assertOptionalString(input.reasonCode, 'reasonCode', { maxLength: 64 });
  assertUrlList(input.photoUrls, 'photoUrls', 10);

  const location = await tx.location.findUnique({
    where: { id: locationId },
    select: { id: true, name: true, active: true, allowNegative: true },
  });
  if (!location) {
    throw new AppError(404, 'NOT_FOUND', 'Location not found');
  }
  if (!location.active) {
    throw new AppError(409, 'INVALID_STATE', 'Location is inactive');
  }

  if (binId) {
    const bin = await tx.bin.findUnique({
      where: { id: binId },
      select: { id: true, locationId: true },
    });
    if (!bin || bin.locationId !== locationId) {
      throw new AppError(409, 'INVALID_STATE', 'Bin does not belong to this location');
    }
  }

  if (input.type === 'NEW_ITEM') {
    if (input.qtyDelta !== undefined) {
      throw new AppError(
        validationStatus,
        validationCode,
        'qtyDelta must not be provided for NEW_ITEM requests',
        [{ field: 'qtyDelta', message: 'Not allowed for NEW_ITEM' }],
      );
    }
    if (!input.newItem) {
      throw new AppError(validationStatus, validationCode, 'newItem is required for NEW_ITEM requests', [
        { field: 'newItem', message: 'Required for NEW_ITEM' },
      ]);
    }
    assertNonEmptyString(input.newItem.name, 'newItem.name', { maxLength: 120 });
    const categoryId = assertUuid(input.newItem.categoryId, 'newItem.categoryId');
    const unitId = assertUuid(input.newItem.unitId, 'newItem.unitId');
    const barcode = assertOptionalString(input.newItem.barcode, 'newItem.barcode', {
      maxLength: 64,
    });

    const [cat, unit] = await Promise.all([
      tx.category.findUnique({ where: { id: categoryId }, select: { id: true } }),
      tx.unit.findUnique({ where: { id: unitId }, select: { id: true } }),
    ]);
    if (!cat || !unit) {
      throw new AppError(validationStatus, validationCode, 'Invalid categoryId or unitId for newItem');
    }
    if (barcode) {
      const existingBarcode = await tx.item.findUnique({
        where: { barcode },
        select: { id: true },
      });
      if (existingBarcode) {
        throw new AppError(409, 'DUPLICATE_BARCODE', 'An item with this barcode already exists', [
          { field: 'newItem.barcode', message: 'Barcode already exists' },
        ]);
      }
    }
    return { location, item: null, normalizedQtyDelta: null as number | null };
  }

  if (!input.itemId) {
    throw new AppError(validationStatus, validationCode, 'itemId is required for stock requests', [
      { field: 'itemId', message: 'Required' },
    ]);
  }
  const itemId = assertUuid(input.itemId, 'itemId');
  const item = await tx.item.findUnique({
    where: { id: itemId },
    select: { id: true, name: true },
  });
  if (!item) {
    throw new AppError(404, 'NOT_FOUND', 'Item not found');
  }

  if (input.type === 'ADJUSTMENT') {
    if (input.qtyDelta === undefined || input.qtyDelta === 0) {
      throw new AppError(validationStatus, validationCode, 'Non-zero qtyDelta is required', [
        { field: 'qtyDelta', message: 'Must be non-zero' },
      ]);
    }
    assertQuantity(input.qtyDelta, 'qtyDelta', { nonZero: true });
  } else if (input.qtyDelta === undefined || input.qtyDelta <= 0) {
    throw new AppError(
      validationStatus,
      validationCode,
      `Positive qtyDelta is required for ${input.type} requests`,
      [{ field: 'qtyDelta', message: 'Must be greater than 0' }],
    );
  } else {
    assertQuantity(input.qtyDelta, 'qtyDelta', { positiveOnly: true });
  }

  if (!input.reasonCode?.trim()) {
    throw new AppError(409, 'REASON_REQUIRED', 'reasonCode is required', [
      { field: 'reasonCode', message: 'Reason code is required' },
    ]);
  }

  const settings = await getSettings();
  const absQty = Math.abs(input.qtyDelta);
  const photoUrls = input.photoUrls ?? [];
  if (absQty > settings.photoRequiredAboveQty && photoUrls.length === 0) {
    throw new AppError(
      409,
      'PHOTO_REQUIRED',
      `Photo evidence is required for quantities above ${settings.photoRequiredAboveQty}`,
      [{ field: 'photoUrls', message: 'At least one photo URL is required' }],
    );
  }

  // R2: DAMAGE, EXPIRED, WRITE_OFF store positive quantity; ADJUSTMENT stores signed difference.
  const normalizedQtyDelta =
    input.type === 'ADJUSTMENT' ? decimalToQty(input.qtyDelta) : decimalToQty(absQty);

  return { location, item, normalizedQtyDelta };
}

async function applyDamageHold(
  tx: Prisma.TransactionClient,
  params: {
    requestId: string;
    itemId: string;
    locationId: string;
    binId: string | null;
    absQty: number;
    allowNegative: boolean;
    reasonCode: string;
    note: string | null;
    actor: ActorMeta & { name: string };
  },
) {
  const chunks = await allocateLocationStock(tx, {
    itemId: params.itemId,
    locationId: params.locationId,
    binId: params.binId,
    qty: params.absQty,
    allowNegative: params.allowNegative,
  });

  await postMovement(
    tx,
    chunks.map((c) => ({
      type: 'DAMAGE',
      itemId: params.itemId,
      locationId: params.locationId,
      binId: c.binId,
      qty: -c.qty,
      onHandDelta: -c.qty,
      damagedDelta: c.qty,
      reasonCode: params.reasonCode,
      note: params.note,
      referenceType: 'REQUEST',
      referenceId: params.requestId,
    })),
    params.actor,
  );
}

async function releaseDamageHold(
  tx: Prisma.TransactionClient,
  params: {
    requestId: string;
    itemId: string;
    locationId: string;
    reasonCode: string;
    note: string | null;
    approvedById?: string | null;
    actor: ActorMeta & { name: string };
  },
) {
  const heldChunks = await repo.findHeldDamageMovements(tx, params.requestId);
  if (heldChunks.length === 0) {
    return;
  }

  await postMovement(
    tx,
    heldChunks.map((c) => ({
      type: 'ADJUSTMENT',
      itemId: params.itemId,
      locationId: params.locationId,
      binId: c.binId,
      qty: c.qty,
      onHandDelta: c.qty,
      damagedDelta: -c.qty,
      reasonCode: params.reasonCode,
      note: params.note,
      approvedById: params.approvedById ?? null,
      referenceType: 'REQUEST',
      referenceId: params.requestId,
    })),
    params.actor,
  );
}

export async function listRequests(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    status?: RequestStatus;
    type?: RequestType;
  },
  user: AuthUser,
) {
  const query = params.q?.trim();
  const where: Prisma.RequestWhereInput = {
    ...(user.role === 'STAFF' ? { requestedById: user.id } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.type ? { type: params.type } : {}),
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

  const { rows, total } = await repo.listRequests({
    where,
    skip: params.skip,
    limit: params.limit,
  });

  return {
    data: rows.map((row) => serializeRequest(row, user)),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function getRequestById(id: string, user: AuthUser) {
  const reqRecord = await repo.findRequestById(id);
  if (!reqRecord) {
    throw new AppError(404, 'NOT_FOUND', 'Request not found');
  }
  if (user.role === 'STAFF' && reqRecord.requestedBy.id !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You can only view your own requests');
  }
  return serializeRequest(reqRecord, user);
}

export async function createRequest(
  tx: Prisma.TransactionClient,
  input: RequestPayloadInput,
  user: AuthUser,
  actor: ActorMeta & { name: string },
) {
  const { location, item, normalizedQtyDelta } = await validateRequestInput(tx, input);

  const systemQty =
    input.itemId !== undefined
      ? await getLocationSystemQty(tx, {
          itemId: input.itemId,
          locationId: input.locationId,
          binId: input.binId ?? null,
        })
      : null;

  const created = await tx.request.create({
    data: {
      type: input.type,
      status: 'PENDING',
      itemId: input.itemId ?? null,
      locationId: input.locationId,
      binId: input.binId ?? null,
      qtyDelta: normalizedQtyDelta,
      systemQty,
      reasonCode: input.reasonCode?.trim() || null,
      note: input.note?.trim() || null,
      photoUrls: (input.photoUrls ?? []) as Prisma.InputJsonValue,
      newItem: input.newItem ? (input.newItem as unknown as Prisma.InputJsonValue) : undefined,
      requestedById: user.id,
    },
    include: repo.REQUEST_INCLUDE,
  });

  if (isDamageHoldType(input.type) && input.itemId && normalizedQtyDelta !== null) {
    await applyDamageHold(tx, {
      requestId: created.id,
      itemId: input.itemId,
      locationId: input.locationId,
      binId: input.binId ?? null,
      absQty: Math.abs(normalizedQtyDelta),
      allowNegative: location.allowNegative,
      reasonCode: input.reasonCode!.trim(),
      note: input.note?.trim() || null,
      actor,
    });
  }

  await notifyAdmins(tx, {
    type: 'REQUEST_PENDING',
    title: `New ${input.type} request`,
    body: `${user.name} submitted a ${input.type} request${item ? ` for ${item.name}` : ''} at ${location.name}`,
    refId: created.id,
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'REQUEST_CREATED',
    entity: 'request',
    entityId: created.id,
    new: { type: created.type, status: created.status, qtyDelta: normalizedQtyDelta },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeRequest(created, user);
}

export async function resubmitRequest(
  id: string,
  input: RequestPayloadInput,
  user: AuthUser,
  actor: ActorMeta & { name: string },
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM requests WHERE id = ${id}::uuid FOR UPDATE`;
    const existing = await tx.request.findUnique({
      where: { id },
      include: repo.REQUEST_INCLUDE,
    });
    if (!existing) {
      throw new AppError(404, 'NOT_FOUND', 'Request not found');
    }
    if (existing.requestedBy.id !== user.id) {
      throw new AppError(403, 'FORBIDDEN', 'Only the request owner can resubmit');
    }
    if (existing.status !== 'SENT_BACK') {
      throw new AppError(409, 'INVALID_STATE', 'Only SENT_BACK requests can be resubmitted');
    }

    // Release any previous held damage quantity before re-validating and re-holding.
    if (isDamageHoldType(existing.type) && existing.itemId) {
      await releaseDamageHold(tx, {
        requestId: existing.id,
        itemId: existing.itemId,
        locationId: existing.locationId,
        reasonCode: 'DAMAGE_RESUBMIT_RELEASE',
        note: 'Released prior hold on resubmit',
        actor,
      });
    }

    const { location, item, normalizedQtyDelta } = await validateRequestInput(tx, input, 409);
    const systemQty =
      input.itemId !== undefined
        ? await getLocationSystemQty(tx, {
            itemId: input.itemId,
            locationId: input.locationId,
            binId: input.binId ?? null,
          })
        : null;

    const updated = await tx.request.update({
      where: { id },
      data: {
        type: input.type,
        status: 'PENDING',
        itemId: input.itemId ?? null,
        locationId: input.locationId,
        binId: input.binId ?? null,
        qtyDelta: normalizedQtyDelta,
        systemQty,
        reasonCode: input.reasonCode?.trim() || null,
        note: input.note?.trim() || null,
        photoUrls: (input.photoUrls ?? []) as Prisma.InputJsonValue,
        newItem: input.newItem ? (input.newItem as unknown as Prisma.InputJsonValue) : undefined,
        decidedById: null,
        decisionComment: null,
        decidedAt: null,
      },
      include: repo.REQUEST_INCLUDE,
    });

    if (isDamageHoldType(input.type) && input.itemId && normalizedQtyDelta !== null) {
      await applyDamageHold(tx, {
        requestId: updated.id,
        itemId: input.itemId,
        locationId: input.locationId,
        binId: input.binId ?? null,
        absQty: Math.abs(normalizedQtyDelta),
        allowNegative: location.allowNegative,
        reasonCode: input.reasonCode!.trim(),
        note: input.note?.trim() || null,
        actor,
      });
    }

    await notifyAdmins(tx, {
      type: 'REQUEST_PENDING',
      title: `Resubmitted ${input.type} request`,
      body: `${user.name} resubmitted a ${input.type} request${item ? ` for ${item.name}` : ''} at ${location.name}`,
      refId: updated.id,
    });

    await writeAuditLog(tx, {
      userId: actor.id,
      action: 'REQUEST_RESUBMITTED',
      entity: 'request',
      entityId: updated.id,
      old: { status: existing.status },
      new: { status: updated.status },
      device: actor.device,
      ip: actor.ip,
    });

    return serializeRequest(updated, user);
  });
}

export async function cancelRequest(
  tx: Prisma.TransactionClient,
  id: string,
  user: AuthUser,
  actor: ActorMeta & { name: string },
) {
  await tx.$queryRaw`SELECT id FROM requests WHERE id = ${id}::uuid FOR UPDATE`;
  const existing = await tx.request.findUnique({
    where: { id },
    include: repo.REQUEST_INCLUDE,
  });
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Request not found');
  }
  if (existing.requestedBy.id !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'Only the request owner can cancel this request');
  }
  if (existing.status !== 'PENDING' && existing.status !== 'SENT_BACK') {
    throw new AppError(409, 'INVALID_STATE', 'Request cannot be cancelled in its current state');
  }

  if (isDamageHoldType(existing.type) && existing.itemId) {
    await releaseDamageHold(tx, {
      requestId: existing.id,
      itemId: existing.itemId,
      locationId: existing.locationId,
      reasonCode: 'DAMAGE_CANCELLED',
      note: 'Released damaged hold upon cancellation',
      actor,
    });
  }

  const updated = await tx.request.update({
    where: { id },
    data: { status: 'CANCELLED' },
    include: repo.REQUEST_INCLUDE,
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'REQUEST_CANCELLED',
    entity: 'request',
    entityId: id,
    old: { status: existing.status },
    new: { status: 'CANCELLED' },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeRequest(updated, user);
}

export async function decideRequest(
  tx: Prisma.TransactionClient,
  id: string,
  input: { decision: 'APPROVE' | 'REJECT' | 'SEND_BACK'; qtyDelta?: number; comment?: string },
  adminUser: AuthUser,
  actor: ActorMeta & { name: string },
) {
  await tx.$queryRaw`SELECT id FROM requests WHERE id = ${id}::uuid FOR UPDATE`;
  const existing = await tx.request.findUnique({
    where: { id },
    include: repo.REQUEST_INCLUDE,
  });
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Request not found');
  }

  if (existing.requestedBy.id === adminUser.id) {
    throw new AppError(422, 'SELF_APPROVAL', 'Users cannot approve their own requests');
  }

  if (existing.status !== 'PENDING') {
    throw new AppError(409, 'INVALID_STATE', 'Only PENDING requests can be decided');
  }

  const comment = assertOptionalString(input.comment, 'comment', { maxLength: 1000 });
  if (input.decision !== 'APPROVE' && !comment) {
    throw new AppError(
      422,
      'REASON_REQUIRED',
      'Comment is required when rejecting or sending back a request',
      [{ field: 'comment', message: 'Comment is required' }],
    );
  }
  if (input.qtyDelta !== undefined) {
    assertQuantity(input.qtyDelta, 'qtyDelta', { nonZero: true });
  }

  let nextStatus: RequestStatus;
  let createdNewItemId: string | undefined;
  let finalQtyDelta: number | undefined;

  if (input.decision === 'APPROVE') {
    nextStatus = 'APPROVED';

    if (isDamageHoldType(existing.type) && existing.itemId) {
      const heldChunks = await repo.findHeldDamageMovements(tx, existing.id);
      if (heldChunks.length > 0) {
        await postMovement(
          tx,
          heldChunks.map((c) => ({
            type: 'WRITE_OFF',
            itemId: existing.itemId!,
            locationId: existing.locationId,
            binId: c.binId,
            qty: 0,
            onHandDelta: 0,
            damagedDelta: -c.qty,
            reasonCode: existing.reasonCode ?? existing.type,
            note: comment ?? existing.note ?? `Confirmed write-off of ${c.qty} damaged unit(s)`,
            approvedById: adminUser.id,
            referenceType: 'REQUEST',
            referenceId: existing.id,
          })),
          actor,
        );
      }
    } else if (existing.type === 'ADJUSTMENT' && existing.itemId) {
      const delta =
        input.qtyDelta !== undefined
          ? decimalToQty(input.qtyDelta)
          : existing.qtyDelta !== null
            ? decimalToQty(existing.qtyDelta)
            : 0;
      if (delta === 0) {
        throw new AppError(409, 'INVALID_STATE', 'Adjustment quantity cannot be zero');
      }
      finalQtyDelta = delta;

      if (delta < 0) {
        const loc = await tx.location.findUniqueOrThrow({
          where: { id: existing.locationId },
          select: { allowNegative: true },
        });
        const chunks = await allocateLocationStock(tx, {
          itemId: existing.itemId,
          locationId: existing.locationId,
          binId: existing.binId,
          qty: Math.abs(delta),
          allowNegative: loc.allowNegative,
        });
        await postMovement(
          tx,
          chunks.map((c) => ({
            type: 'ADJUSTMENT',
            itemId: existing.itemId!,
            locationId: existing.locationId,
            binId: c.binId,
            qty: -c.qty,
            reasonCode: existing.reasonCode ?? 'ADJUSTMENT',
            note: comment ?? existing.note ?? null,
            approvedById: adminUser.id,
            referenceType: 'REQUEST',
            referenceId: existing.id,
          })),
          actor,
        );
      } else {
        await postMovement(
          tx,
          [
            {
              type: 'ADJUSTMENT',
              itemId: existing.itemId,
              locationId: existing.locationId,
              binId: existing.binId,
              qty: delta,
              reasonCode: existing.reasonCode ?? 'ADJUSTMENT',
              note: comment ?? existing.note ?? null,
              approvedById: adminUser.id,
              referenceType: 'REQUEST',
              referenceId: existing.id,
            },
          ],
          actor,
        );
      }
    } else if (existing.type === 'WRITE_OFF' && existing.itemId) {
      const absQty = Math.abs(
        input.qtyDelta ?? (existing.qtyDelta !== null ? decimalToQty(existing.qtyDelta) : 0),
      );
      if (absQty <= 0) {
        throw new AppError(409, 'INVALID_STATE', 'Write-off quantity must be positive');
      }
      finalQtyDelta = decimalToQty(absQty);
      const loc = await tx.location.findUniqueOrThrow({
        where: { id: existing.locationId },
        select: { allowNegative: true },
      });
      const chunks = await allocateLocationStock(tx, {
        itemId: existing.itemId,
        locationId: existing.locationId,
        binId: existing.binId,
        qty: absQty,
        allowNegative: loc.allowNegative,
      });
      await postMovement(
        tx,
        chunks.map((c) => ({
          type: 'WRITE_OFF',
          itemId: existing.itemId!,
          locationId: existing.locationId,
          binId: c.binId,
          qty: -c.qty,
          reasonCode: existing.reasonCode ?? 'WRITE_OFF',
          note: comment ?? existing.note ?? null,
          approvedById: adminUser.id,
          referenceType: 'REQUEST',
          referenceId: existing.id,
        })),
        actor,
      );
    } else if (existing.type === 'NEW_ITEM' && existing.newItem) {
      const draft = existing.newItem as unknown as NewItemDraftInput;
      const barcode = draft.barcode?.trim() || null;

      // R6: admin creates item via POST /items first, then approves request.
      // Link existing matching item if present; otherwise create as fallback.
      const existingByBarcode = barcode
        ? await tx.item.findUnique({ where: { barcode }, select: { id: true } })
        : null;
      const existingByAttributes =
        existingByBarcode ??
        (await tx.item.findFirst({
          where: {
            name: { equals: draft.name.trim(), mode: 'insensitive' },
            categoryId: draft.categoryId,
            unitId: draft.unitId,
          },
          orderBy: { createdAt: 'desc' },
          select: { id: true },
        }));

      if (existingByAttributes) {
        createdNewItemId = existingByAttributes.id;
      } else {
        const sku = `SKU-REQ-${crypto.randomInt(100000, 999999)}`;
        const createdItem = await tx.item.create({
          data: {
            sku,
            name: draft.name.trim(),
            barcode,
            categoryId: draft.categoryId,
            unitId: draft.unitId,
            archived: false,
          },
        });
        createdNewItemId = createdItem.id;
      }
    }
  } else if (input.decision === 'REJECT') {
    nextStatus = 'REJECTED';
    if (isDamageHoldType(existing.type) && existing.itemId) {
      await releaseDamageHold(tx, {
        requestId: existing.id,
        itemId: existing.itemId,
        locationId: existing.locationId,
        reasonCode: 'DAMAGE_REJECTED',
        note: comment ?? null,
        approvedById: adminUser.id,
        actor,
      });
    }
  } else {
    // SEND_BACK: DAMAGE/EXPIRED remains held in damaged
    nextStatus = 'SENT_BACK';
  }

  const updated = await tx.request.update({
    where: { id },
    data: {
      status: nextStatus,
      ...(createdNewItemId ? { itemId: createdNewItemId } : {}),
      ...(finalQtyDelta !== undefined ? { qtyDelta: finalQtyDelta } : {}),
      decidedById: adminUser.id,
      decisionComment: comment ?? null,
      decidedAt: new Date(),
    },
    include: repo.REQUEST_INCLUDE,
  });

  await tx.notification.create({
    data: {
      userId: existing.requestedBy.id,
      type: 'REQUEST_DECIDED',
      title: `Request ${nextStatus.toLowerCase().replace('_', ' ')}`,
      body: `Your ${existing.type} request was ${nextStatus.toLowerCase().replace('_', ' ')}${comment ? `: ${comment}` : ''}`,
      refType: 'REQUEST',
      refId: updated.id,
      read: false,
    },
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'REQUEST_DECIDED',
    entity: 'request',
    entityId: updated.id,
    old: { status: existing.status },
    new: { status: nextStatus, decision: input.decision, comment: comment ?? null },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeRequest(updated, adminUser);
}
