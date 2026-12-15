import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../lib/db.js';
import type { AuthUser } from '../lib/types.js';
import {
  assertLocationAccess,
  getAllowedLocationIds,
  requireLocationScope,
} from '../middleware/location-scope.js';
import { hasPermission, requireAdmin, requirePermission } from '../middleware/permission.js';
import { errorHandler } from '../middleware/error.js';

describe('Role, permission, location-scope middleware, and DB constraints', () => {
  let mainWarehouseId = '';
  let storeAId = '';
  let adminAuthUser: AuthUser;
  let staffAuthUser: AuthUser;

  beforeAll(async () => {
    const mainWarehouse = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    const storeA = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    mainWarehouseId = mainWarehouse.id;
    storeAId = storeA.id;

    adminAuthUser = {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Admin',
      email: 'admin@smartinventory.local',
      phone: null,
      role: 'ADMIN',
      status: 'ACTIVE',
      mustChangePassword: false,
      theme: 'CLASSIC',
      permissions: {
        viewCost: true,
        editItems: true,
        createTransfers: true,
        exportData: true,
        printLabels: true,
        approveSmallAdjustments: true,
        approvalLimitQty: 999999,
      },
      locationIds: [mainWarehouseId],
      sessionVersion: 1,
    };

    staffAuthUser = {
      id: '11111111-1111-4111-8111-111111111112',
      name: 'Staff',
      email: 'staff@smartinventory.local',
      phone: null,
      role: 'STAFF',
      status: 'ACTIVE',
      mustChangePassword: false,
      theme: 'CLASSIC',
      permissions: {
        viewCost: false,
        editItems: false,
        createTransfers: true,
        exportData: false,
        printLabels: true,
        approveSmallAdjustments: false,
        approvalLimitQty: 5,
      },
      locationIds: [mainWarehouseId],
      sessionVersion: 1,
    };
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function buildTestApp(user: AuthUser) {
    const testApp = express();
    testApp.use(express.json());
    testApp.use((req, _res, next) => {
      req.user = user;
      next();
    });

    testApp.get('/admin-only', requireAdmin, (_req, res) => {
      res.json({ ok: true });
    });

    testApp.get('/edit-items', requirePermission('editItems'), (_req, res) => {
      res.json({ ok: true });
    });

    testApp.get('/create-transfers', requirePermission('createTransfers'), (_req, res) => {
      res.json({ ok: true });
    });

    testApp.post(
      '/locations/:id/action',
      requireLocationScope({ param: 'id', required: true }),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    testApp.post(
      '/body-location',
      requireLocationScope({ body: 'locationId', required: true }),
      (_req, res) => {
        res.json({ ok: true });
      },
    );

    testApp.get('/query-location', requireLocationScope({ query: 'locationId' }), (_req, res) => {
      res.json({ ok: true });
    });

    testApp.use(errorHandler);
    return testApp;
  }

  it('enforces role and permission flags properly', async () => {
    const adminApp = buildTestApp(adminAuthUser);
    const staffApp = buildTestApp(staffAuthUser);

    expect(hasPermission(adminAuthUser, 'viewCost')).toBe(true);
    expect(hasPermission(staffAuthUser, 'viewCost')).toBe(false);
    expect(hasPermission(staffAuthUser, 'createTransfers')).toBe(true);

    expect((await request(adminApp).get('/admin-only')).status).toBe(200);
    const staffAdminRes = await request(staffApp).get('/admin-only');
    expect(staffAdminRes.status).toBe(403);
    expect(staffAdminRes.body.error.code).toBe('FORBIDDEN');

    expect((await request(adminApp).get('/edit-items')).status).toBe(200);
    const staffEditRes = await request(staffApp).get('/edit-items');
    expect(staffEditRes.status).toBe(403);
    expect(staffEditRes.body.error.code).toBe('FORBIDDEN');

    expect((await request(staffApp).get('/create-transfers')).status).toBe(200);
  });

  it('enforces location scope for staff while allowing admin across all locations', async () => {
    const adminApp = buildTestApp(adminAuthUser);
    const staffApp = buildTestApp(staffAuthUser);

    expect(getAllowedLocationIds(adminAuthUser)).toBeNull();
    expect(getAllowedLocationIds(staffAuthUser)).toEqual([mainWarehouseId]);

    expect(() => assertLocationAccess(adminAuthUser, storeAId)).not.toThrow();
    expect(() => assertLocationAccess(staffAuthUser, mainWarehouseId)).not.toThrow();
    expect(() => assertLocationAccess(staffAuthUser, storeAId)).toThrow();

    // Admin can access unassigned location
    expect((await request(adminApp).post(`/locations/${storeAId}/action`)).status).toBe(200);

    // Staff allowed in assigned location
    expect((await request(staffApp).post(`/locations/${mainWarehouseId}/action`)).status).toBe(200);
    expect(
      (await request(staffApp).post('/body-location').send({ locationId: mainWarehouseId })).status,
    ).toBe(200);
    expect((await request(staffApp).get(`/query-location?locationId=${mainWarehouseId}`)).status).toBe(
      200,
    );

    // Staff denied in unassigned location
    const paramDenied = await request(staffApp).post(`/locations/${storeAId}/action`);
    expect(paramDenied.status).toBe(403);
    expect(paramDenied.body.error.code).toBe('LOCATION_FORBIDDEN');

    const bodyDenied = await request(staffApp)
      .post('/body-location')
      .send({ locationId: storeAId });
    expect(bodyDenied.status).toBe(403);
    expect(bodyDenied.body.error.code).toBe('LOCATION_FORBIDDEN');

    const queryDenied = await request(staffApp).get(`/query-location?locationId=${storeAId}`);
    expect(queryDenied.status).toBe(403);
    expect(queryDenied.body.error.code).toBe('LOCATION_FORBIDDEN');
  });

  it('enforces stock_balances NULLS NOT DISTINCT and stock_movements immutability trigger', async () => {
    const item = await prisma.item.findUniqueOrThrow({ where: { sku: 'SKU-001' } });
    const movement = await prisma.stockMovement.findFirstOrThrow({ where: { itemId: item.id } });

    // Trigger must block UPDATE and DELETE on stock_movements
    await expect(
      prisma.$executeRaw`UPDATE stock_movements SET note = 'tampered' WHERE id = ${movement.id}::uuid`,
    ).rejects.toThrow(/append-only ledger/i);

    await expect(
      prisma.$executeRaw`DELETE FROM stock_movements WHERE id = ${movement.id}::uuid`,
    ).rejects.toThrow(/append-only ledger/i);

    // NULLS NOT DISTINCT must prevent duplicate (item_id, location_id, NULL) balances
    await prisma.stockBalance.create({
      data: {
        itemId: item.id,
        locationId: storeAId,
        binId: null,
        onHand: 1,
        reserved: 0,
        damaged: 0,
      },
    });

    try {
      await expect(
        prisma.stockBalance.create({
          data: {
            itemId: item.id,
            locationId: storeAId,
            binId: null,
            onHand: 2,
            reserved: 0,
            damaged: 0,
          },
        }),
      ).rejects.toThrow();
    } finally {
      await prisma.stockBalance.deleteMany({
        where: { itemId: item.id, locationId: storeAId, binId: null },
      });
    }
  });
});
