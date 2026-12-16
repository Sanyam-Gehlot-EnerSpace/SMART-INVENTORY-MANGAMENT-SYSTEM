import type { Prisma, TransferStatus } from '@prisma/client';
import { writeAuditLog } from '../../lib/audit.js';
import { AppError } from '../../lib/errors.js';
import { decimalToQty } from '../../lib/serializers.js';
import {
  assertNonEmptyString,
  assertOptionalString,
  assertQuantity,
  assertStockLines,
  assertUuid,
} from '../../lib/validators.js';
import type { AuthUser } from '../../lib/types.js';
import {
  assertLocationAccess,
  getAllowedLocationIds,
} from '../../middleware/location-scope.js';
import type { ActorMeta } from '../master-data/service.js';
import { getSettings } from '../settings/service.js';
import { allocateLocationStock } from '../stock/allocation.js';
import { evaluateLowStockAlerts, postMovement, type PostMovementLine } from '../stock/service.js';
import * as repo from './repo.js';
import { serializeTransfer } from './serializer.js';

interface LockedBalanceRow {
  id: string;
  bin_id: string | null;
  on_hand: Prisma.Decimal;
  reserved: Prisma.Decimal;
}

const STAFF_VISIBLE_DEST_STATUSES: TransferStatus[] = [
  'IN_TRANSIT',
  'RECEIVED',
  'MISMATCH',
];

async function notifyLocationStaff(
  tx: Prisma.TransactionClient,
  params: { locationId: string; title: string; body: string; refId: string },
) {
  const userLocations = await tx.userLocation.findMany({
    where: {
      locationId: params.locationId,
      user: { status: 'ACTIVE' },
    },
    select: { userId: true },
  });
  const userIds = [...new Set(userLocations.map((ul) => ul.userId))];
  if (userIds.length === 0) {
    return;
  }
  await tx.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      type: 'TRANSFER_INCOMING',
      title: params.title,
      body: params.body,
      refType: 'TRANSFER',
      refId: params.refId,
      read: false,
    })),
  });
}

async function notifyAdminsTransferPending(
  tx: Prisma.TransactionClient,
  params: { title: string; body: string; refId: string },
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
      type: 'REQUEST_PENDING',
      title: params.title,
      body: params.body,
      refType: 'TRANSFER',
      refId: params.refId,
      read: false,
    })),
  });
}

async function notifyAdminsMismatch(
  tx: Prisma.TransactionClient,
  params: { title: string; body: string; refId: string },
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
      type: 'TRANSFER_MISMATCH',
      title: params.title,
      body: params.body,
      refType: 'TRANSFER',
      refId: params.refId,
      read: false,
    })),
  });
}

async function reserveSourceStock(
  tx: Prisma.TransactionClient,
  params: {
    itemId: string;
    locationId: string;
    qty: number;
    allowNegative: boolean;
  },
) {
  const chunks = await allocateLocationStock(tx, {
    itemId: params.itemId,
    locationId: params.locationId,
    qty: params.qty,
    allowNegative: params.allowNegative,
  });

  for (const chunk of chunks) {
    if (chunk.binId === null) {
      await tx.$executeRaw`
        INSERT INTO stock_balances (id, item_id, location_id, bin_id, on_hand, reserved, damaged, created_at, updated_at)
        VALUES (gen_random_uuid(), ${params.itemId}::uuid, ${params.locationId}::uuid, NULL, 0, 0, 0, NOW(), NOW())
        ON CONFLICT (item_id, location_id, bin_id) DO NOTHING
      `;
    }
    const rows = await tx.$queryRaw<LockedBalanceRow[]>`
      SELECT id, bin_id, on_hand, reserved
      FROM stock_balances
      WHERE item_id = ${params.itemId}::uuid
        AND location_id = ${params.locationId}::uuid
        AND bin_id IS NOT DISTINCT FROM ${chunk.binId}::uuid
      FOR UPDATE
    `;
    const row = rows[0]!;
    await tx.stockBalance.update({
      where: { id: row.id },
      data: { reserved: decimalToQty(decimalToQty(row.reserved) + chunk.qty) },
    });
  }
}

async function allocateReservedChunks(
  tx: Prisma.TransactionClient,
  params: { itemId: string; locationId: string; qty: number },
): Promise<Array<{ balanceId: string; binId: string | null; qty: number; currentReserved: number }>> {
  const rows = await tx.$queryRaw<LockedBalanceRow[]>`
    SELECT id, bin_id, on_hand, reserved
    FROM stock_balances
    WHERE item_id = ${params.itemId}::uuid
      AND location_id = ${params.locationId}::uuid
      AND reserved > 0
    ORDER BY bin_id ASC NULLS FIRST
    FOR UPDATE
  `;

  let remaining = decimalToQty(params.qty);
  const chunks: Array<{
    balanceId: string;
    binId: string | null;
    qty: number;
    currentReserved: number;
  }> = [];

  for (const row of rows) {
    if (remaining <= 0) {
      break;
    }
    const reserved = decimalToQty(row.reserved);
    const take = Math.min(reserved, remaining);
    if (take > 0) {
      chunks.push({
        balanceId: row.id,
        binId: row.bin_id,
        qty: decimalToQty(take),
        currentReserved: reserved,
      });
      remaining = decimalToQty(remaining - take);
    }
  }

  if (remaining > 0) {
    throw new AppError(
      409,
      'INSUFFICIENT_STOCK',
      'Reserved stock is insufficient to complete this transfer',
    );
  }

  return chunks;
}

export async function listTransfers(
  params: {
    page: number;
    limit: number;
    skip: number;
    q?: string;
    status?: TransferStatus;
    direction?: 'in' | 'out';
    locationId?: string;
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

  const scopeFilter: Prisma.TransferWhereInput = (() => {
    if (user.role === 'STAFF') {
      const locMatcher = params.locationId
        ? params.locationId
        : { in: allowedLocationIds! };

      if (params.direction === 'in') {
        if (params.status && !STAFF_VISIBLE_DEST_STATUSES.includes(params.status)) {
          return { id: '00000000-0000-0000-0000-000000000000' };
        }
        return {
          toLocationId: locMatcher,
          status: params.status ?? { in: STAFF_VISIBLE_DEST_STATUSES },
        };
      }

      if (params.direction === 'out') {
        return {
          fromLocationId: locMatcher,
          ...(params.status ? { status: params.status } : {}),
        };
      }

      return {
        OR: [
          { fromLocationId: locMatcher },
          {
            toLocationId: locMatcher,
            status: { in: STAFF_VISIBLE_DEST_STATUSES },
          },
        ],
        ...(params.status ? { status: params.status } : {}),
      };
    }

    if (params.direction === 'in') {
      return {
        ...(params.locationId ? { toLocationId: params.locationId } : {}),
        ...(params.status ? { status: params.status } : {}),
      };
    }
    if (params.direction === 'out') {
      return {
        ...(params.locationId ? { fromLocationId: params.locationId } : {}),
        ...(params.status ? { status: params.status } : {}),
      };
    }
    if (params.locationId) {
      return {
        OR: [{ fromLocationId: params.locationId }, { toLocationId: params.locationId }],
        ...(params.status ? { status: params.status } : {}),
      };
    }
    return params.status ? { status: params.status } : {};
  })();

  const query = params.q?.trim();
  const where: Prisma.TransferWhereInput = {
    ...scopeFilter,
    ...(query
      ? {
          OR: [
            { number: { contains: query, mode: 'insensitive' } },
            { lines: { some: { item: { name: { contains: query, mode: 'insensitive' } } } } },
          ],
        }
      : {}),
  };

  const { rows, total } = await repo.listTransfers({
    where,
    skip: params.skip,
    limit: params.limit,
  });

  return {
    data: rows.map(serializeTransfer),
    meta: { page: params.page, limit: params.limit, total },
  };
}

export async function getTransferById(id: string, user: AuthUser) {
  const transfer = await repo.findTransferById(id);
  if (!transfer) {
    throw new AppError(404, 'NOT_FOUND', 'Transfer not found');
  }
  if (user.role === 'STAFF') {
    const hasFrom = user.locationIds.includes(transfer.fromLocationId);
    const hasTo = user.locationIds.includes(transfer.toLocationId);
    if (!hasFrom && !hasTo) {
      throw new AppError(403, 'LOCATION_FORBIDDEN', 'You do not have access to this transfer');
    }
    if (!hasFrom && !STAFF_VISIBLE_DEST_STATUSES.includes(transfer.status)) {
      throw new AppError(
        403,
        'LOCATION_FORBIDDEN',
        'Pending or rejected transfers are not visible to destination staff',
      );
    }
  }
  return serializeTransfer(transfer);
}

export async function createTransfer(
  tx: Prisma.TransactionClient,
  input: {
    fromLocationId: string;
    toLocationId: string;
    lines: Array<{ itemId: string; qty: number }>;
  },
  user: AuthUser,
  actor: ActorMeta & { name: string },
) {
  const fromLocationId = assertUuid(input.fromLocationId, 'fromLocationId');
  const toLocationId = assertUuid(input.toLocationId, 'toLocationId');
  const validatedLines = assertStockLines(input.lines);

  assertLocationAccess(user, fromLocationId);

  if (fromLocationId === toLocationId) {
    throw new AppError(
      409,
      'INVALID_STATE',
      'Source and destination locations must be different',
      [{ field: 'toLocationId', message: 'Destination must differ from source location' }],
    );
  }

  const [fromLoc, toLoc] = await Promise.all([
    tx.location.findUnique({
      where: { id: fromLocationId },
      select: { id: true, name: true, active: true, allowNegative: true },
    }),
    tx.location.findUnique({
      where: { id: toLocationId },
      select: { id: true, name: true, active: true },
    }),
  ]);

  if (!fromLoc || !toLoc) {
    throw new AppError(404, 'NOT_FOUND', 'Source or destination location not found');
  }
  if (!fromLoc.active || !toLoc.active) {
    throw new AppError(409, 'INVALID_STATE', 'Source and destination locations must be active');
  }

  // Merge duplicate itemId lines cleanly
  const mergedQtyByItem = new Map<string, number>();
  for (const line of validatedLines) {
    mergedQtyByItem.set(
      line.itemId,
      decimalToQty((mergedQtyByItem.get(line.itemId) ?? 0) + line.qty),
    );
  }
  const mergedLines = [...mergedQtyByItem.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([itemId, qty]) => ({ itemId, qty }));

  const items = await tx.item.findMany({
    where: { id: { in: mergedLines.map((l) => l.itemId) } },
    select: { id: true },
  });
  if (items.length !== mergedLines.length) {
    throw new AppError(404, 'NOT_FOUND', 'One or more items not found');
  }

  const settings = await getSettings();
  const totalQty = mergedLines.reduce((acc, l) => decimalToQty(acc + l.qty), 0);
  const needsApproval = user.role !== 'ADMIN' && totalQty > settings.transferApprovalQty;
  const initialStatus: TransferStatus = needsApproval ? 'PENDING_APPROVAL' : 'IN_TRANSIT';
  const transferNumber = await repo.nextTransferNumber(tx);

  const created = await tx.transfer.create({
    data: {
      number: transferNumber,
      fromLocationId,
      toLocationId,
      status: initialStatus,
      createdById: user.id,
      ...(!needsApproval
        ? {
            decidedById: user.id,
            decidedAt: new Date(),
          }
        : {}),
      lines: {
        createMany: {
          data: mergedLines.map((l) => ({
            itemId: l.itemId,
            sentQty: l.qty,
          })),
        },
      },
    },
    include: repo.TRANSFER_INCLUDE,
  });

  if (needsApproval) {
    for (const line of mergedLines) {
      await reserveSourceStock(tx, {
        itemId: line.itemId,
        locationId: fromLocationId,
        qty: line.qty,
        allowNegative: fromLoc.allowNegative,
      });
    }
    await evaluateLowStockAlerts(
      tx,
      mergedLines.map((line) => ({ itemId: line.itemId, locationId: fromLocationId })),
    );
    await notifyAdminsTransferPending(tx, {
      title: `Transfer approval needed: ${created.number}`,
      body: `${user.name} requested transfer ${created.number} from ${fromLoc.name} to ${toLoc.name}`,
      refId: created.id,
    });
  } else {
    const movementLines: PostMovementLine[] = [];
    for (const line of mergedLines) {
      const chunks = await allocateLocationStock(tx, {
        itemId: line.itemId,
        locationId: fromLocationId,
        qty: line.qty,
        allowNegative: fromLoc.allowNegative,
      });
      for (const c of chunks) {
        movementLines.push({
          type: 'TRANSFER_OUT',
          itemId: line.itemId,
          locationId: fromLocationId,
          binId: c.binId,
          qty: -c.qty,
          reasonCode: 'TRANSFER_DISPATCH',
          note: `Transfer ${created.number} to ${toLoc.name}`,
          referenceType: 'TRANSFER',
          referenceId: created.id,
        });
      }
    }

    await postMovement(tx, movementLines, actor);
    await notifyLocationStaff(tx, {
      locationId: toLocationId,
      title: `Incoming transfer ${created.number}`,
      body: `${created.number} dispatched from ${fromLoc.name}`,
      refId: created.id,
    });
  }

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'TRANSFER_CREATED',
    entity: 'transfer',
    entityId: created.id,
    new: { number: created.number, status: created.status, totalQty },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeTransfer(created);
}

export async function decideTransfer(
  tx: Prisma.TransactionClient,
  id: string,
  input: { decision: 'APPROVE' | 'REJECT'; comment?: string },
  adminUser: AuthUser,
  actor: ActorMeta & { name: string },
) {
  await tx.$queryRaw`SELECT id FROM transfers WHERE id = ${id}::uuid FOR UPDATE`;
  const existing = await tx.transfer.findUnique({
    where: { id },
    include: {
      ...repo.TRANSFER_INCLUDE,
      fromLocation: { select: { id: true, name: true } },
      toLocation: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Transfer not found');
  }

  if (existing.status !== 'PENDING_APPROVAL') {
    throw new AppError(
      409,
      'INVALID_STATE',
      'Only PENDING_APPROVAL transfers can be decided',
    );
  }

  if (existing.createdById === adminUser.id) {
    throw new AppError(
      403,
      'SELF_APPROVAL',
      'You cannot approve or reject your own transfer',
    );
  }

  const nextStatus: TransferStatus =
    input.decision === 'APPROVE' ? 'IN_TRANSIT' : 'REJECTED';
  const decisionComment = assertOptionalString(input.comment, 'comment', { maxLength: 1000 }) ?? null;

  if (input.decision === 'REJECT') {
    for (const line of existing.lines) {
      const chunks = await allocateReservedChunks(tx, {
        itemId: line.itemId,
        locationId: existing.fromLocationId,
        qty: decimalToQty(line.sentQty),
      });
      for (const chunk of chunks) {
        await tx.stockBalance.update({
          where: { id: chunk.balanceId },
          data: { reserved: decimalToQty(chunk.currentReserved - chunk.qty) },
        });
      }
    }

    await tx.notification.create({
      data: {
        userId: existing.createdById,
        type: 'REQUEST_DECIDED',
        title: `Transfer ${existing.number} rejected`,
        body: decisionComment
          ? `${existing.number} was rejected: ${decisionComment}`
          : `Transfer ${existing.number} was rejected and source stock reservation was released.`,
        refType: 'TRANSFER',
        refId: existing.id,
        read: false,
      },
    });
  } else {
    const movementLines: PostMovementLine[] = [];
    for (const line of existing.lines) {
      const chunks = await allocateReservedChunks(tx, {
        itemId: line.itemId,
        locationId: existing.fromLocationId,
        qty: decimalToQty(line.sentQty),
      });
      for (const chunk of chunks) {
        movementLines.push({
          type: 'TRANSFER_OUT',
          itemId: line.itemId,
          locationId: existing.fromLocationId,
          binId: chunk.binId,
          qty: -chunk.qty,
          onHandDelta: -chunk.qty,
          reservedDelta: -chunk.qty,
          reasonCode: 'TRANSFER_DISPATCH',
          note: `Transfer ${existing.number} approved to ${existing.toLocation.name}`,
          approvedById: adminUser.id,
          referenceType: 'TRANSFER',
          referenceId: existing.id,
        });
      }
    }

    await postMovement(tx, movementLines, actor);
    await notifyLocationStaff(tx, {
      locationId: existing.toLocationId,
      title: `Incoming transfer ${existing.number}`,
      body: `${existing.number} dispatched from ${existing.fromLocation.name}`,
      refId: existing.id,
    });
  }

  const updated = await tx.transfer.update({
    where: { id },
    data: {
      status: nextStatus,
      decidedById: adminUser.id,
      decisionComment,
      decidedAt: new Date(),
    },
    include: repo.TRANSFER_INCLUDE,
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'TRANSFER_DECIDED',
    entity: 'transfer',
    entityId: id,
    old: { status: existing.status },
    new: { status: nextStatus, decision: input.decision, comment: input.comment ?? null },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeTransfer(updated);
}

export async function receiveTransfer(
  tx: Prisma.TransactionClient,
  id: string,
  input: { lines: Array<{ itemId: string; receivedQty: number }> },
  user: AuthUser,
  actor: ActorMeta & { name: string },
) {
  await tx.$queryRaw`SELECT id FROM transfers WHERE id = ${id}::uuid FOR UPDATE`;
  const existing = await tx.transfer.findUnique({
    where: { id },
    include: {
      ...repo.TRANSFER_INCLUDE,
      fromLocation: { select: { name: true } },
      toLocation: { select: { name: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Transfer not found');
  }

  assertLocationAccess(user, existing.toLocationId);

  if (existing.status !== 'IN_TRANSIT') {
    throw new AppError(409, 'INVALID_STATE', 'Only IN_TRANSIT transfers can be received');
  }

  const transferLinesByItem = new Map(existing.lines.map((l) => [l.itemId, l]));
  const receivedByItem = new Map<string, number>();

  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i]!;
    const itemId = assertUuid(line.itemId, `lines.${i}.itemId`);
    const receivedQty = assertQuantity(line.receivedQty, `lines.${i}.receivedQty`, {
      min: 0,
      max: 1_000_000,
    });
    if (!transferLinesByItem.has(itemId)) {
      throw new AppError(409, 'INVALID_STATE', 'Item is not part of this transfer');
    }
    if (receivedByItem.has(itemId)) {
      throw new AppError(409, 'INVALID_STATE', 'Duplicate itemId in receive lines');
    }
    receivedByItem.set(itemId, receivedQty);
  }

  const movementLines: PostMovementLine[] = [];
  let hasMismatch = false;

  for (const tLine of existing.lines) {
    const receivedQty = receivedByItem.get(tLine.itemId) ?? 0;
    const sentQty = decimalToQty(tLine.sentQty);
    if (receivedQty !== sentQty) {
      hasMismatch = true;
    }

    await tx.transferLine.update({
      where: { id: tLine.id },
      data: { receivedQty },
    });

    if (receivedQty > 0) {
      movementLines.push({
        type: 'TRANSFER_IN',
        itemId: tLine.itemId,
        locationId: existing.toLocationId,
        binId: null,
        qty: receivedQty,
        reasonCode: 'TRANSFER_RECEIPT',
        note: `Received from ${existing.fromLocation.name} (${existing.number})`,
        referenceType: 'TRANSFER',
        referenceId: existing.id,
      });
    }
  }

  if (movementLines.length > 0) {
    await postMovement(tx, movementLines, actor);
  }

  const nextStatus: TransferStatus = hasMismatch ? 'MISMATCH' : 'RECEIVED';

  if (hasMismatch) {
    await notifyAdminsMismatch(tx, {
      title: `Transfer mismatch: ${existing.number}`,
      body: `Received quantities for ${existing.number} at ${existing.toLocation.name} differ from sent quantities`,
      refId: existing.id,
    });
  }

  const updated = await tx.transfer.update({
    where: { id },
    data: {
      status: nextStatus,
      receivedAt: new Date(),
    },
    include: repo.TRANSFER_INCLUDE,
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'TRANSFER_RECEIVED',
    entity: 'transfer',
    entityId: id,
    old: { status: existing.status },
    new: { status: nextStatus },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeTransfer(updated);
}

export async function resolveTransfer(
  tx: Prisma.TransactionClient,
  id: string,
  input: { action: 'ACCEPT' | 'ADJUST_SOURCE'; note: string },
  adminUser: AuthUser,
  actor: ActorMeta & { name: string },
) {
  const note = assertNonEmptyString(input.note, 'note', { maxLength: 1000 });
  await tx.$queryRaw`SELECT id FROM transfers WHERE id = ${id}::uuid FOR UPDATE`;
  const existing = await tx.transfer.findUnique({
    where: { id },
    include: {
      ...repo.TRANSFER_INCLUDE,
      fromLocation: { select: { id: true, allowNegative: true } },
    },
  });

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Transfer not found');
  }

  if (existing.status !== 'MISMATCH') {
    throw new AppError(409, 'INVALID_STATE', 'Only MISMATCH transfers can be resolved');
  }

  if (input.action === 'ADJUST_SOURCE') {
    const adjustmentLines: PostMovementLine[] = [];
    for (const line of existing.lines) {
      const sentQty = decimalToQty(line.sentQty);
      const receivedQty =
        line.receivedQty !== null ? decimalToQty(line.receivedQty) : 0;
      const diff = decimalToQty(sentQty - receivedQty);
      if (diff === 0) {
        continue;
      }

      if (diff > 0) {
        adjustmentLines.push({
          type: 'ADJUSTMENT',
          itemId: line.itemId,
          locationId: existing.fromLocationId,
          binId: null,
          qty: diff,
          reasonCode: 'TRANSFER_MISMATCH_RETURN',
          note,
          approvedById: adminUser.id,
          referenceType: 'TRANSFER',
          referenceId: existing.id,
        });
      } else {
        const chunks = await allocateLocationStock(tx, {
          itemId: line.itemId,
          locationId: existing.fromLocationId,
          qty: Math.abs(diff),
          allowNegative: existing.fromLocation.allowNegative,
        });
        for (const c of chunks) {
          adjustmentLines.push({
            type: 'ADJUSTMENT',
            itemId: line.itemId,
            locationId: existing.fromLocationId,
            binId: c.binId,
            qty: -c.qty,
            reasonCode: 'TRANSFER_MISMATCH_OVERAGE',
            note,
            approvedById: adminUser.id,
            referenceType: 'TRANSFER',
            referenceId: existing.id,
          });
        }
      }
    }

    if (adjustmentLines.length > 0) {
      await postMovement(tx, adjustmentLines, actor);
    }
  }

  const updated = await tx.transfer.update({
    where: { id },
    data: {
      status: 'RECEIVED',
      resolvedById: adminUser.id,
      resolutionAction: input.action,
      resolutionNote: input.note.trim(),
      resolvedAt: new Date(),
    },
    include: repo.TRANSFER_INCLUDE,
  });

  await writeAuditLog(tx, {
    userId: actor.id,
    action: 'TRANSFER_RESOLVED',
    entity: 'transfer',
    entityId: id,
    old: { status: existing.status },
    new: { status: 'RECEIVED', action: input.action, note: input.note.trim() },
    device: actor.device,
    ip: actor.ip,
  });

  return serializeTransfer(updated);
}
