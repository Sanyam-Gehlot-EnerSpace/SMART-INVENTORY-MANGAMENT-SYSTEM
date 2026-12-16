import crypto from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Items, lookup, cost stripping, and reorder rules', () => {
  let adminToken = '';
  let staffToken = '';
  let editorStaffToken = '';
  let categoryId = '';
  let unitId = '';
  let mainWarehouseId = '';
  let storeAId = '';

  const createdItemIds: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    adminToken = adminLogin.body.data.accessToken as string;

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    staffToken = staffLogin.body.data.accessToken as string;

    const cat = await prisma.category.findFirstOrThrow();
    const unit = await prisma.unit.findFirstOrThrow();
    const wh = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    const store = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    categoryId = cat.id;
    unitId = unit.id;
    mainWarehouseId = wh.id;
    storeAId = store.id;

    // Create a staff user with editItems permission (but viewCost: false)
    const suffix = Date.now();
    const editorEmail = `item-editor-${suffix}@smartinventory.local`;
    const pass = 'Editor@1234';
    const editor = await prisma.user.create({
      data: {
        name: 'Item Editor Staff',
        email: editorEmail,
        passwordHash: await argon2.hash(pass),
        role: 'STAFF',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: false,
          editItems: true,
          createTransfers: false,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: false,
          approvalLimitQty: 0,
        },
        userLocations: { create: { locationId: mainWarehouseId } },
      },
    });
    createdUserIds.push(editor.id);

    const editorLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: editorEmail, password: pass });
    editorStaffToken = editorLogin.body.data.accessToken as string;
  });

  afterAll(async () => {
    if (createdItemIds.length > 0) {
      await prisma.item.deleteMany({ where: { id: { in: createdItemIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('strips costPrice for staff without viewCost and formats money as strings', async () => {
    const adminList = await request(app)
      .get('/api/v1/items?q=SKU-001')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminList.status).toBe(200);
    expect(adminList.body.data[0].costPrice).toBe('950.00');
    expect(adminList.body.data[0].sellingPrice).toBe('1250.50');

    const staffList = await request(app)
      .get('/api/v1/items?q=SKU-001')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffList.status).toBe(200);
    expect('costPrice' in staffList.body.data[0]).toBe(false);
    expect(staffList.body.data[0].sellingPrice).toBe('1250.50');
  });

  it('enforces editItems permission and returns 409 on duplicate SKU or barcode', async () => {
    const suffix = Date.now();
    const sku1 = `TEST-SKU-${suffix}-1`;
    const sku2 = `TEST-SKU-${suffix}-2`;
    const barcode1 = `999${String(suffix).slice(-10)}`;
    const barcode2 = `998${String(suffix).slice(-10)}`;

    // Staff without editItems is forbidden
    const forbiddenCreate = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        sku: sku1,
        name: 'Denied Item',
        categoryId,
        unitId,
      });
    expect(forbiddenCreate.status).toBe(403);
    expect(forbiddenCreate.body.error.code).toBe('FORBIDDEN');

    // Staff WITH editItems succeeds and costPrice is omitted from response
    const create1 = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${editorStaffToken}`)
      .send({
        sku: sku1,
        name: 'Test Drill Bit Set',
        barcode: barcode1,
        categoryId,
        unitId,
        costPrice: '120',
        sellingPrice: '199.5',
      });
    expect(create1.status).toBe(201);
    const id1 = create1.body.data.id as string;
    createdItemIds.push(id1);
    expect('costPrice' in create1.body.data).toBe(false);
    expect(create1.body.data.sellingPrice).toBe('199.50');

    // Duplicate SKU returns 409 DUPLICATE_SKU
    const dupSku = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: sku1,
        name: 'Duplicate SKU Item',
        barcode: barcode2,
        categoryId,
        unitId,
      });
    expect(dupSku.status).toBe(409);
    expect(dupSku.body.error.code).toBe('DUPLICATE_SKU');

    // Duplicate barcode returns 409 DUPLICATE_BARCODE
    const dupBarcode = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: sku2,
        name: 'Duplicate Barcode Item',
        barcode: barcode1,
        categoryId,
        unitId,
      });
    expect(dupBarcode.status).toBe(409);
    expect(dupBarcode.body.error.code).toBe('DUPLICATE_BARCODE');

    // Create second item cleanly, then test PATCH 409 collisions & archive
    const create2 = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: sku2,
        name: 'Second Item',
        barcode: barcode2,
        categoryId,
        unitId,
        costPrice: '50.00',
      });
    expect(create2.status).toBe(201);
    const id2 = create2.body.data.id as string;
    createdItemIds.push(id2);
    expect(create2.body.data.costPrice).toBe('50.00');

    const patchDupSku = await request(app)
      .patch(`/api/v1/items/${id2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sku: sku1 });
    expect(patchDupSku.status).toBe(409);
    expect(patchDupSku.body.error.code).toBe('DUPLICATE_SKU');

    const patchDupBarcode = await request(app)
      .patch(`/api/v1/items/${id2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ barcode: barcode1 });
    expect(patchDupBarcode.status).toBe(409);
    expect(patchDupBarcode.body.error.code).toBe('DUPLICATE_BARCODE');

    const patchArchive = await request(app)
      .patch(`/api/v1/items/${id2}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ archived: true });
    expect(patchArchive.status).toBe(200);
    expect(patchArchive.body.data.archived).toBe(true);

    const archivedOnly = await request(app)
      .get(`/api/v1/items?archived=true&q=${encodeURIComponent(sku2)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(archivedOnly.status).toBe(200);
    expect(archivedOnly.body.data).toHaveLength(1);
  });

  it('looks up items by barcode/SKU scoped to allowed locations and updates reorder rules', async () => {
    const sku002 = await prisma.item.findUniqueOrThrow({ where: { sku: 'SKU-002' } });
    // Temporarily add stock balance in Store A (unassigned to staff) to verify lookup location scoping
    const tempBalance = await prisma.stockBalance.create({
      data: {
        itemId: sku002.id,
        locationId: storeAId,
        binId: null,
        onHand: 12,
        reserved: 0,
        damaged: 0,
      },
    });

    try {
      const adminLookup = await request(app)
        .get('/api/v1/items/lookup?code=8901234567891')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminLookup.status).toBe(200);
      expect(adminLookup.body.data.costPrice).toBe('180.00');
      const adminLocations = (adminLookup.body.data.stock as Array<{ locationId: string }>).map(
        (s) => s.locationId,
      );
      expect(adminLocations).toContain(mainWarehouseId);
      expect(adminLocations).toContain(storeAId);

      const staffLookup = await request(app)
        .get('/api/v1/items/lookup?code=SKU-002')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(staffLookup.status).toBe(200);
      expect('costPrice' in staffLookup.body.data).toBe(false);
      expect(staffLookup.body.data.stock).toHaveLength(1);
      expect(staffLookup.body.data.stock[0].locationId).toBe(mainWarehouseId);
      expect(staffLookup.body.data.stock[0].health).toBe('LOW');

      const notFound = await request(app)
        .get('/api/v1/items/lookup?code=DOES-NOT-EXIST')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(notFound.status).toBe(404);
    } finally {
      await prisma.stockBalance.delete({ where: { id: tempBalance.id } });
    }

    // Reorder rules: staff forbidden, admin succeeds
    const staffRules = await request(app)
      .put(`/api/v1/items/${sku002.id}/reorder-rules`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        rules: [{ locationId: mainWarehouseId, min: 5, max: 40, reorderLevel: 10 }],
      });
    expect(staffRules.status).toBe(403);

    const adminRules = await request(app)
      .put(`/api/v1/items/${sku002.id}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rules: [{ locationId: mainWarehouseId, min: 5, max: 40, reorderLevel: 10 }],
      });
    expect(adminRules.status).toBe(200);
    expect(adminRules.body.data).toEqual([
      { locationId: mainWarehouseId, min: 5, max: 40, reorderLevel: 10 },
    ]);
  });

  it('previews CSV item import with row errors and commits valid batch idempotently (admin only)', async () => {
    const cat = await prisma.category.findFirstOrThrow();
    const unit = await prisma.unit.findFirstOrThrow();
    const suffix = Date.now();
    const skuA = `CSV-A-${suffix}`;
    const skuB = `CSV-B-${suffix}`;

    const badCsv = [
      'sku,name,barcode,category,unit,costPrice,sellingPrice',
      `${skuA},Safety Goggles,,${cat.name},${unit.symbol},12.50,19.99`,
      `,Missing SKU,,${cat.name},${unit.symbol},10.00,15.00`,
      `${skuA},Duplicate In CSV,,UnknownCategory,${unit.symbol},bad-price,20.00`,
    ].join('\n');

    // Staff cannot import CSV
    const staffPreview = await request(app)
      .post('/api/v1/items/import/preview')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ csv: badCsv });
    expect(staffPreview.status).toBe(403);

    // Admin preview catches row-level validation errors without writing
    const previewRes = await request(app)
      .post('/api/v1/items/import/preview')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ csv: badCsv });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.totalRows).toBe(3);
    expect(previewRes.body.data.validCount).toBe(1);
    expect(previewRes.body.data.errorCount).toBeGreaterThanOrEqual(4);

    // Commit fails on invalid CSV
    const rejectCommit = await request(app)
      .post('/api/v1/items/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ csv: badCsv });
    expect(rejectCommit.status).toBe(400);

    // Valid CSV commits atomically & idempotently
    const goodCsv = [
      'sku,name,barcode,category,unit,costPrice,sellingPrice',
      `${skuA},Safety Goggles,990001${suffix},${cat.name},${unit.symbol},12.50,19.99`,
      `${skuB},Steel Tape Measure,990002${suffix},${cat.name},${unit.symbol},20.00,35.00`,
    ].join('\n');

    const okKey = crypto.randomUUID();
    const commitRes = await request(app)
      .post('/api/v1/items/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', okKey)
      .send({ csv: goodCsv });
    expect(commitRes.status).toBe(201);
    expect(commitRes.body.data.createdCount).toBe(2);
    for (const item of commitRes.body.data.items as Array<{ id: string }>) {
      createdItemIds.push(item.id);
    }

    // Replaying same Idempotency-Key returns same 201 result without duplicate error
    const replayRes = await request(app)
      .post('/api/v1/items/import')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', okKey)
      .send({ csv: goodCsv });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.createdCount).toBe(2);
  });

  it('generates an EAN-13 barcode when missing and blocks duplicate generation', async () => {
    const cat = await prisma.category.findFirstOrThrow();
    const unit = await prisma.unit.findFirstOrThrow();
    const suffix = Date.now();

    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `NO-BC-${suffix}`,
        name: 'Item Without Barcode',
        categoryId: cat.id,
        unitId: unit.id,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.id as string;
    createdItemIds.push(itemId);

    const forbidden = await request(app)
      .post(`/api/v1/items/${itemId}/barcode`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID());
    expect(forbidden.status).toBe(403);

    const genKey = crypto.randomUUID();
    const generated = await request(app)
      .post(`/api/v1/items/${itemId}/barcode`)
      .set('Authorization', `Bearer ${editorStaffToken}`)
      .set('Idempotency-Key', genKey);
    expect(generated.status).toBe(200);
    expect(generated.body.data.barcode).toMatch(/^20\d{11}$/);

    // Replaying same key returns same item cleanly
    const replay = await request(app)
      .post(`/api/v1/items/${itemId}/barcode`)
      .set('Authorization', `Bearer ${editorStaffToken}`)
      .set('Idempotency-Key', genKey);
    expect(replay.status).toBe(200);
    expect(replay.body.data.barcode).toBe(generated.body.data.barcode);

    // Calling again with a new key fails with 409 INVALID_STATE
    const duplicateGen = await request(app)
      .post(`/api/v1/items/${itemId}/barcode`)
      .set('Authorization', `Bearer ${editorStaffToken}`)
      .set('Idempotency-Key', crypto.randomUUID());
    expect(duplicateGen.status).toBe(409);
  });

  it('validates money prices and reorder rules boundaries and persists exact values to PostgreSQL', async () => {
    const cat = await prisma.category.findFirstOrThrow();
    const brand = await prisma.brand.findFirstOrThrow();
    const unit = await prisma.unit.findFirstOrThrow();
    const suffix = Date.now();

    // Invalid money values
    for (const badPrice of ['-1', '12.345', '1e3', '100000000.00', 'abc', '']) {
      const badRes = await request(app)
        .post('/api/v1/items')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: `BAD-PRC-${suffix}`,
          name: 'Bad Price Item',
          categoryId: cat.id,
          unitId: unit.id,
          costPrice: badPrice,
        });
      expect(badRes.status).toBe(400);
    }

    // Unknown field rejected
    const unknownRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `UNK-${suffix}`,
        name: 'Unknown Field Item',
        categoryId: cat.id,
        unitId: unit.id,
        extraProp: 'nope',
      });
    expect(unknownRes.status).toBe(400);

    // Valid boundary item: 0 costPrice allowed, 99999999.99 upper bound allowed, selling < cost allowed without blocking
    const createdItem = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `BND-SKU-${suffix}`,
        name: `Boundary Item ${suffix}`,
        barcode: `899000${String(suffix).slice(-6)}`,
        categoryId: cat.id,
        brandId: brand.id,
        unitId: unit.id,
        imageUrl: 'https://example.com/item.jpg',
        costPrice: '99999999.99',
        sellingPrice: '0',
      });
    expect(createdItem.status).toBe(201);
    const itemId = createdItem.body.data.id as string;
    createdItemIds.push(itemId);
    expect(createdItem.body.data.costPrice).toBe('99999999.99');
    expect(createdItem.body.data.sellingPrice).toBe('0.00');

    const dbItem = await prisma.item.findUniqueOrThrow({ where: { id: itemId } });
    expect(dbItem.costPrice?.toString()).toBe('99999999.99');
    expect(Number(dbItem.sellingPrice)).toBe(0);

    // Reorder rules: enforce min <= reorderLevel <= max, <= 1,000,000, max 3 decimals, single rule per item+location, active location
    const reorderBelowMin = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rules: [{ locationId: mainWarehouseId, min: 10, reorderLevel: 9, max: 50 }] });
    expect(reorderBelowMin.status).toBe(400);

    const reorderAboveMax = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rules: [{ locationId: mainWarehouseId, min: 10, reorderLevel: 51, max: 50 }] });
    expect(reorderAboveMax.status).toBe(400);

    const tooManyDecimals = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rules: [{ locationId: mainWarehouseId, min: 1.1234, reorderLevel: 5, max: 10 }] });
    expect(tooManyDecimals.status).toBe(400);

    const overMaxBound = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rules: [{ locationId: mainWarehouseId, min: 0, reorderLevel: 10, max: 1_000_000.001 }] });
    expect(overMaxBound.status).toBe(400);

    const dupLocation = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rules: [
          { locationId: mainWarehouseId, min: 0, reorderLevel: 5, max: 10 },
          { locationId: mainWarehouseId, min: 1, reorderLevel: 6, max: 12 },
        ],
      });
    expect(dupLocation.status).toBe(400);

    // Inactive location rejected
    const inactiveLoc = await prisma.location.create({
      data: {
        name: `Inactive Test ${suffix}`,
        code: `INA-${String(suffix).slice(-6)}`,
        type: 'WAREHOUSE',
        active: false,
      },
    });
    const inactiveRule = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rules: [{ locationId: inactiveLoc.id, min: 0, reorderLevel: 5, max: 10 }] });
    expect(inactiveRule.status).toBe(409);
    await prisma.location.delete({ where: { id: inactiveLoc.id } });

    // Valid boundary rule persisted cleanly in PostgreSQL
    const validRule = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rules: [
          { locationId: mainWarehouseId, min: 0, reorderLevel: 0.125, max: 1_000_000 },
        ],
      });
    expect(validRule.status).toBe(200);
    expect(validRule.body.data).toEqual([
      { locationId: mainWarehouseId, min: 0, reorderLevel: 0.125, max: 1_000_000 },
    ]);

    const dbRule = await prisma.reorderRule.findUniqueOrThrow({
      where: { itemId_locationId: { itemId, locationId: mainWarehouseId } },
    });
    expect(Number(dbRule.min)).toBe(0);
    expect(Number(dbRule.reorderLevel)).toBe(0.125);
    expect(Number(dbRule.max)).toBe(1_000_000);
  });
});
