import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';
import { formatDateInTimeZone, getDashboardSummary } from './service.js';

describe('Dashboard & CSV Reports (/api/v1/dashboard, /api/v1/reports)', () => {
  let adminToken = '';
  let staffToken = '';
  let exporterStaffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';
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

    mainWarehouseId = (await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } })).id;
    storeAId = (await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } })).id;

    const suffix = Date.now();
    const email = `exporter-${suffix}@smartinventory.local`;
    const pass = 'Export@1234';
    const exporter = await prisma.user.create({
      data: {
        name: 'Exporter Staff',
        email,
        passwordHash: await argon2.hash(pass),
        role: 'STAFF',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: false,
          exportData: true,
          printLabels: false,
          approveSmallAdjustments: false,
          approvalLimitQty: 0,
        },
        userLocations: { create: { locationId: mainWarehouseId } },
      },
    });
    createdUserIds.push(exporter.id);

    const expLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: pass });
    exporterStaffToken = expLogin.body.data.accessToken as string;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('returns dashboard summary for admin and rejects staff with 403', async () => {
    const staffRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(403);
    expect(staffRes.body.error.code).toBe('FORBIDDEN');

    const adminRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.data.stockValue).toMatch(/^\d+\.\d{2}$/);
    expect(adminRes.body.data.skuCount).toBeGreaterThanOrEqual(20);
    expect(adminRes.body.data.health.low).toBeGreaterThanOrEqual(2);
    expect(adminRes.body.data.movementsByDay).toHaveLength(7);
    expect(adminRes.body.data.lowStock.length).toBeLessThanOrEqual(10);

    const filteredRes = await request(app)
      .get(`/api/v1/dashboard/summary?locationId=${mainWarehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(filteredRes.status).toBe(200);

    // R11: Company timezone grouping shifts UTC boundary dates (19:00 UTC -> next day in Asia/Kolkata +05:30)
    const utcTimestamp = new Date('2026-12-14T19:00:00.000Z');
    expect(formatDateInTimeZone(utcTimestamp, 'UTC')).toBe('2026-12-14');
    expect(formatDateInTimeZone(utcTimestamp, 'Asia/Kolkata')).toBe('2026-12-15');

    const istSummary = await getDashboardSummary(undefined, 'Asia/Kolkata');
    expect(istSummary.movementsByDay).toHaveLength(7);
    expect(istSummary.movementsByDay[6]?.date).toBe(
      formatDateInTimeZone(new Date(), 'Asia/Kolkata'),
    );
  });

  it('exports stock, movements, and low-stock CSVs with exportData permission and location scope', async () => {
    // Staff without exportData is forbidden
    const forbiddenStock = await request(app)
      .get('/api/v1/reports/stock.csv')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(forbiddenStock.status).toBe(403);

    // Exporter staff querying unassigned Store A gets 403 LOCATION_FORBIDDEN across all CSV endpoints
    for (const endpoint of ['stock.csv', 'movements.csv', 'low-stock.csv']) {
      const forbiddenLoc = await request(app)
        .get(`/api/v1/reports/${endpoint}?locationId=${storeAId}`)
        .set('Authorization', `Bearer ${exporterStaffToken}`);
      expect(forbiddenLoc.status).toBe(403);
      expect(forbiddenLoc.body.error.code).toBe('LOCATION_FORBIDDEN');
    }

    // Exporter staff querying without locationId only sees WH-MAIN (never Store A)
    const scopedMovements = await request(app)
      .get('/api/v1/reports/movements.csv')
      .set('Authorization', `Bearer ${exporterStaffToken}`);
    expect(scopedMovements.status).toBe(200);
    expect(scopedMovements.text).not.toContain('Store A');

    const scopedLowStock = await request(app)
      .get('/api/v1/reports/low-stock.csv')
      .set('Authorization', `Bearer ${exporterStaffToken}`);
    expect(scopedLowStock.status).toBe(200);
    expect(scopedLowStock.text).not.toContain('Store A');

    // Exporter staff querying allowed location succeeds
    const stockCsv = await request(app)
      .get(`/api/v1/reports/stock.csv?locationId=${mainWarehouseId}`)
      .set('Authorization', `Bearer ${exporterStaffToken}`);
    expect(stockCsv.status).toBe(200);
    expect(stockCsv.headers['content-type']).toContain('text/csv');
    expect(stockCsv.text.split('\n')[0]).toBe(
      'sku,itemName,location,onHand,reserved,available,damaged,health',
    );
    expect(stockCsv.text).toContain('SKU-001');
    expect(stockCsv.text).not.toContain('Store A');

    // Admin movements CSV
    const movementsCsv = await request(app)
      .get('/api/v1/reports/movements.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(movementsCsv.status).toBe(200);
    expect(movementsCsv.headers['content-type']).toContain('text/csv');
    expect(movementsCsv.text.split('\n')[0]).toBe(
      'id,type,sku,location,qty,userName,createdAt',
    );

    // Admin low-stock CSV
    const lowCsv = await request(app)
      .get('/api/v1/reports/low-stock.csv')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(lowCsv.status).toBe(200);
    expect(lowCsv.headers['content-type']).toContain('text/csv');
    expect(lowCsv.text.split('\n')[0]).toBe(
      'sku,itemName,location,available,reorderLevel,health',
    );
    expect(lowCsv.text).toContain('SKU-002');
  });
});
