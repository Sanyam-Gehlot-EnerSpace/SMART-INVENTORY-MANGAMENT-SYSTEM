import crypto from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Stock module, postMovement, idempotency, concurrency & location scope', () => {
  let adminToken = '';
  let adminUserId = '';
  let staffToken = '';
  let staffUserId = '';
  let adjStaffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';
  let binA1Id = '';
  let binA2Id = '';
  let categoryId = '';
  let unitId = '';

  const createdUserIds: string[] = [];
  const createdItemIds: string[] = [];

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    adminToken = adminLogin.body.data.accessToken as string;
    adminUserId = adminLogin.body.data.user.id as string;

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    staffToken = staffLogin.body.data.accessToken as string;
    staffUserId = staffLogin.body.data.user.id as string;

    const wh = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    const store = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    mainWarehouseId = wh.id;
    storeAId = store.id;

    const bin1 = await prisma.bin.findUniqueOrThrow({
      where: { locationId_code: { locationId: mainWarehouseId, code: 'A-01-01' } },
    });
    const bin2 = await prisma.bin.findUniqueOrThrow({
      where: { locationId_code: { locationId: mainWarehouseId, code: 'A-01-02' } },
    });
    binA1Id = bin1.id;
    binA2Id = bin2.id;

    const cat = await prisma.category.findFirstOrThrow();
    const unit = await prisma.unit.findFirstOrThrow();
    categoryId = cat.id;
    unitId = unit.id;

    // Staff user with approveSmallAdjustments and approvalLimitQty = 5
    const suffix = Date.now();
    const adjEmail = `adj-staff-${suffix}@smartinventory.local`;
    const pass = 'AdjStaff@1234';
    const adjUser = await prisma.user.create({
      data: {
        name: 'Adjustment Staff',
        email: adjEmail,
        passwordHash: await argon2.hash(pass),
        role: 'STAFF',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 5,
        },
        userLocations: { create: { locationId: mainWarehouseId } },
      },
    });
    createdUserIds.push(adjUser.id);

    const adjLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: adjEmail, password: pass });
    adjStaffToken = adjLogin.body.data.accessToken as string;
  });

  afterAll(async () => {
    if (createdItemIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { refId: { in: createdItemIds } },
      });
      await prisma.stockMovement.deleteMany({
        where: { itemId: { in: createdItemIds } },
      }).catch(() => {
        // Trigger prevents deleting stock_movements; clean items in test DB only if unused,
        // or leave ledger rows when foreign-keyed. Delete test items only when no movements exist.
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.idempotencyKey.deleteMany({
        where: { userId: { in: [...createdUserIds, adminUserId, staffUserId] } },
      });
    }
    await prisma.$disconnect();
  });

  async function createTestItem(skuPrefix: string, imageUrl?: string) {
    const suffix = `${Date.now()}-${crypto.randomInt(1000, 9999)}`;
    const res = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `${skuPrefix}-${suffix}`,
        name: `Test Item ${suffix}`,
        barcode: `77${String(Date.now()).slice(-8)}${crypto.randomInt(100, 999)}`,
        categoryId,
        unitId,
        ...(imageUrl ? { imageUrl } : {}),
      });
    expect(res.status).toBe(201);
    const itemId = res.body.data.id as string;
    createdItemIds.push(itemId);
    return itemId;
  }

  it('lists stock with locationName, imageUrl, unitSymbol, categoryId filter, and location scope', async () => {
    const itemId = await createTestItem('STK-LIST', '/uploads/test-item.jpg');

    const openRes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 15, binId: binA1Id }],
      });
    expect(openRes.status).toBe(201);

    const openStoreRes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: storeAId,
        lines: [{ itemId, qty: 7 }],
      });
    expect(openStoreRes.status).toBe(201);

    // Admin sees both locations and categoryId filter works
    const adminStock = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&categoryId=${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminStock.status).toBe(200);
    expect(adminStock.body.data).toHaveLength(2);
    const whLevel = (adminStock.body.data as Array<Record<string, unknown>>).find(
      (s) => s.locationId === mainWarehouseId,
    )!;
    expect(whLevel.locationName).toBe('Main Warehouse');
    expect(whLevel.imageUrl).toBe('/uploads/test-item.jpg');
    expect(whLevel.unitSymbol).toBeTypeOf('string');
    expect(whLevel.binId).toBe(binA1Id);
    expect(whLevel.binCode).toBe('A-01-01');
    expect(whLevel.onHand).toBe(15);
    expect(whLevel.available).toBe(15);

    // Staff sees ONLY assigned location WH-MAIN
    const staffStock = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffStock.status).toBe(200);
    expect(staffStock.body.data).toHaveLength(1);
    expect(staffStock.body.data[0].locationId).toBe(mainWarehouseId);

    // Staff querying unassigned Store A gets empty list (never leaks ST-A data)
    const staffStoreFilter = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${storeAId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffStoreFilter.status).toBe(200);
    expect(staffStoreFilter.body.data).toHaveLength(0);
    expect(staffStoreFilter.body.meta.total).toBe(0);

    // Health filter LOW returns seeded low-stock items
    const lowStock = await request(app)
      .get('/api/v1/stock?health=LOW')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lowStock.status).toBe(200);
    expect((lowStock.body.data as Array<{ health: string }>).length).toBeGreaterThanOrEqual(2);
    for (const row of lowStock.body.data as Array<{ health: string }>) {
      expect(row.health).toBe('LOW');
    }
  });

  it('prevents negative stock under concurrent stock-out requests', async () => {
    const itemId = await createTestItem('CONC-OUT');

    const openRes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 10 }],
      });
    expect(openRes.status).toBe(201);

    // Fire 5 concurrent stock-out requests of qty=4 (total requested 20 against 10 onHand)
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post('/api/v1/stock/out')
          .set('Authorization', `Bearer ${staffToken}`)
          .set('Idempotency-Key', crypto.randomUUID())
          .send({
            locationId: mainWarehouseId,
            lines: [{ itemId, qty: 4 }],
            purpose: 'SALE',
          }),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(successes).toHaveLength(2);
    expect(conflicts).toHaveLength(3);
    for (const conflict of conflicts) {
      expect(conflict.body.error.code).toBe('INSUFFICIENT_STOCK');
    }

    const finalStock = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${mainWarehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(finalStock.status).toBe(200);
    expect(finalStock.body.data[0].onHand).toBe(2);
    expect(finalStock.body.data[0].available).toBe(2);
  });

  it('enforces Idempotency-Key replay (sequential & concurrent) and rejects payload mismatch', async () => {
    const itemId = await createTestItem('IDEMP');
    const idempKey = crypto.randomUUID();

    // Concurrent replay with same Idempotency-Key posts only once
    const concurrentReplays = await Promise.all(
      Array.from({ length: 3 }, () =>
        request(app)
          .post('/api/v1/stock/in')
          .set('Authorization', `Bearer ${staffToken}`)
          .set('Idempotency-Key', idempKey)
          .send({
            locationId: mainWarehouseId,
            lines: [{ itemId, qty: 12 }],
            note: 'Batch 1',
          }),
      ),
    );

    for (const r of concurrentReplays) {
      expect(r.status).toBe(201);
    }
    const movementId0 = concurrentReplays[0]!.body.data[0].id;
    expect(concurrentReplays[1]!.body.data[0].id).toBe(movementId0);
    expect(concurrentReplays[2]!.body.data[0].id).toBe(movementId0);

    // Sequential replay returns exact same response and does not double-count
    const sequentialReplay = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', idempKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 12 }],
        note: 'Batch 1',
      });
    expect(sequentialReplay.status).toBe(201);
    expect(sequentialReplay.body.data[0].id).toBe(movementId0);

    const stockRes = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${mainWarehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(stockRes.body.data[0].onHand).toBe(12);

    // Reusing key with a different body on the SAME endpoint (/stock/out) returns 409 INVALID_STATE (R10)
    const outKey = crypto.randomUUID();
    const firstOut = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', outKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 2 }],
        purpose: 'SALE',
      });
    expect(firstOut.status).toBe(201);

    const sameEndpointMismatch = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', outKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 5 }],
        purpose: 'SALE',
      });
    expect(sameEndpointMismatch.status).toBe(409);
    expect(sameEndpointMismatch.body.error.code).toBe('INVALID_STATE');

    // Reusing key on a different endpoint also returns 409 INVALID_STATE
    const mismatchRes = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', idempKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 1 }],
        purpose: 'SALE',
      });
    expect(mismatchRes.status).toBe(409);
    expect(mismatchRes.body.error.code).toBe('INVALID_STATE');
  });

  it('enforces location scope, permissions, OTHER reasonCode, bin moves, reversal, and low-stock alert', async () => {
    const itemId = await createTestItem('FLOWS');

    // Set reorder rule (reorderLevel = 10)
    await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rules: [{ locationId: mainWarehouseId, min: 5, max: 50, reorderLevel: 10 }],
      });

    // Staff cannot post opening stock (403 FORBIDDEN)
    const staffOpening = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 20, binId: binA1Id }] });
    expect(staffOpening.status).toBe(403);

    // Admin posts opening stock; duplicate opening fails 409
    const adminOpening = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 20, binId: binA1Id }] });
    expect(adminOpening.status).toBe(201);

    const dupOpening = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 5, binId: binA1Id }] });
    expect(dupOpening.status).toBe(409);

    // Staff stock-in in unassigned Store A -> 403 LOCATION_FORBIDDEN
    const forbiddenIn = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: storeAId, lines: [{ itemId, qty: 5 }] });
    expect(forbiddenIn.status).toBe(403);
    expect(forbiddenIn.body.error.code).toBe('LOCATION_FORBIDDEN');

    // Staff stock-in in WH-MAIN -> 201 + notifies admin with MANUAL_RECEIPT
    const staffIn = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 5, binId: binA1Id }] });
    expect(staffIn.status).toBe(201);

    const manualReceiptNotif = await prisma.notification.findFirst({
      where: {
        userId: adminUserId,
        type: 'MANUAL_RECEIPT',
        refId: staffIn.body.data[0].id as string,
      },
    });
    expect(manualReceiptNotif).not.toBeNull();

    // Staff stock-out with purpose OTHER without reasonCode -> 409 REASON_REQUIRED
    const missingReason = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 1, binId: binA1Id }],
        purpose: 'OTHER',
      });
    expect(missingReason.status).toBe(409);
    expect(missingReason.body.error.code).toBe('REASON_REQUIRED');

    // Stock-out bringing total from 25 down to 8 (<= reorderLevel 10) triggers LOW_STOCK notification
    const dropOut = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 17, binId: binA1Id }],
        purpose: 'SALE',
      });
    expect(dropOut.status).toBe(201);

    const lowStockNotif = await prisma.notification.findFirst({
      where: {
        userId: adminUserId,
        type: 'LOW_STOCK',
        refId: itemId,
      },
    });
    expect(lowStockNotif).not.toBeNull();

    const staffLowStockNotif = await prisma.notification.findFirst({
      where: {
        userId: staffUserId,
        type: 'LOW_STOCK',
        refId: itemId,
      },
    });
    expect(staffLowStockNotif).not.toBeNull();

    // Bin move: move 3 from A-01-01 to A-01-02
    const binMove = await request(app)
      .post('/api/v1/stock/bin-moves')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        itemId,
        fromBinId: binA1Id,
        toBinId: binA2Id,
        qty: 3,
      });
    expect(binMove.status).toBe(201);
    expect(binMove.body.data).toHaveLength(2);

    // Adjustments: regular staff forbidden; adjStaff within limit (<=5) succeeds, above (>5) forbidden
    const regularAdj = await request(app)
      .post('/api/v1/stock/adjustments')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        itemId,
        binId: binA1Id,
        qtyDelta: -1,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(regularAdj.status).toBe(403);

    const tooBigAdj = await request(app)
      .post('/api/v1/stock/adjustments')
      .set('Authorization', `Bearer ${adjStaffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        itemId,
        binId: binA1Id,
        qtyDelta: -6,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(tooBigAdj.status).toBe(403);

    const smallAdj = await request(app)
      .post('/api/v1/stock/adjustments')
      .set('Authorization', `Bearer ${adjStaffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        itemId,
        binId: binA1Id,
        qtyDelta: -2,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(smallAdj.status).toBe(201);
    const adjMovementId = smallAdj.body.data.id as string;

    // Reverse movement: staff forbidden; admin succeeds; double-reverse returns 409
    const staffReverse = await request(app)
      .post(`/api/v1/stock/movements/${adjMovementId}/reverse`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ note: 'Cannot reverse' });
    expect(staffReverse.status).toBe(403);

    const adminReverse = await request(app)
      .post(`/api/v1/stock/movements/${adjMovementId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ note: 'Miscounted shelf' });
    expect(adminReverse.status).toBe(201);
    expect(adminReverse.body.data.type).toBe('REVERSAL');
    expect(adminReverse.body.data.qty).toBe(2);
    expect(adminReverse.body.data.reversalOfId).toBe(adjMovementId);

    const doubleReverse = await request(app)
      .post(`/api/v1/stock/movements/${adjMovementId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ note: 'Duplicate reverse' });
    expect(doubleReverse.status).toBe(409);

    // Movements visibility: staff sees only own movements; admin sees all
    const staffMovements = await request(app)
      .get(`/api/v1/stock/movements?itemId=${itemId}`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffMovements.status).toBe(200);
    for (const m of staffMovements.body.data as Array<{ userId: string }>) {
      expect(m.userId).toBe(staffUserId);
    }

    const adminMovements = await request(app)
      .get(`/api/v1/stock/movements?itemId=${itemId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminMovements.status).toBe(200);
    expect(adminMovements.body.data.length).toBeGreaterThan(staffMovements.body.data.length);

    // C4.9: Audit log recorded for stock movements
    const movementAudit = await prisma.auditLog.findFirst({
      where: {
        action: 'STOCK_MOVEMENT_POSTED',
        entity: 'stock_movement',
        entityId: adminReverse.body.data.id as string,
      },
    });
    expect(movementAudit).not.toBeNull();
  });

  it('allows negative stock only when location allowNegative=true (FEATURES §10.1)', async () => {
    const itemId = await createTestItem('ALLOW-NEG');
    const locRes = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `NegAllowed-${Date.now()}`,
        code: `NEG-${Date.now()}`,
        type: 'STORE',
        allowNegative: true,
      });
    expect(locRes.status).toBe(201);
    const negLocId = locRes.body.data.id as string;

    const outRes = await request(app)
      .post('/api/v1/stock/out')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: negLocId,
        lines: [{ itemId, qty: 3 }],
        purpose: 'SALE',
      });
    expect(outRes.status).toBe(201);

    const balRes = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${negLocId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(balRes.status).toBe(200);
    expect(balRes.body.data[0].onHand).toBe(-3);
  });

  it('enforces opening stock rules: admin only, atomicity, bin belongs to location, active location, 1 opening per item+location, and idempotency', async () => {
    const itemA = await createTestItem('OPEN-A');
    const itemB = await createTestItem('OPEN-B');

    // Non-admin rejected
    const staffOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId: itemA, qty: 10 }] });
    expect(staffOpen.status).toBe(403);

    // Qty <= 0 or > 3 decimals rejected
    const zeroQty = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId: itemA, qty: 0 }] });
    expect(zeroQty.status).toBe(400);

    const fourDecimals = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId: itemA, qty: 1.2345 }] });
    expect(fourDecimals.status).toBe(400);

    // Atomicity: line 1 valid (itemA), line 2 bin from Store A (wrong location) -> all rolled back
    const storeBin = await prisma.bin.findFirstOrThrow({ where: { locationId: storeAId } });
    const atomicFail = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [
          { itemId: itemA, qty: 5, binId: binA1Id },
          { itemId: itemB, qty: 5, binId: storeBin.id },
        ],
      });
    expect(atomicFail.status).toBe(409);
    expect(
      await prisma.stockMovement.count({
        where: { itemId: { in: [itemA, itemB] }, locationId: mainWarehouseId },
      }),
    ).toBe(0);

    // Inactive location rejected
    const inactiveLoc = await prisma.location.create({
      data: {
        name: `Inactive Open ${Date.now()}`,
        code: `INO-${String(Date.now()).slice(-6)}`,
        type: 'WAREHOUSE',
        active: false,
      },
    });
    const inactiveOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: inactiveLoc.id, lines: [{ itemId: itemA, qty: 5 }] });
    expect(inactiveOpen.status).toBe(409);
    await prisma.location.delete({ where: { id: inactiveLoc.id } });

    // Valid opening stock with 3 decimals + Idempotency-Key replay
    const idemKey = crypto.randomUUID();
    const okOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId: itemA, qty: 12.345, binId: binA1Id }],
      });
    expect(okOpen.status).toBe(201);
    expect(okOpen.body.data[0].type).toBe('OPENING');
    expect(okOpen.body.data[0].qty).toBe(12.345);

    const replayOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId: itemA, qty: 12.345, binId: binA1Id }],
      });
    expect(replayOpen.status).toBe(201);

    // Second attempt for same item + location (even with different bin) rejected & mentions Adjustment
    const secondOpen = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId: itemA, qty: 5, binId: binA2Id }],
      });
    expect(secondOpen.status).toBe(409);
    expect(String(secondOpen.body.error.message)).toMatch(/adjustment/i);

    const dbMovements = await prisma.stockMovement.findMany({
      where: { itemId: itemA, locationId: mainWarehouseId, type: 'OPENING' },
    });
    expect(dbMovements).toHaveLength(1);
    expect(Number(dbMovements[0]!.qty)).toBe(12.345);
  });
});
