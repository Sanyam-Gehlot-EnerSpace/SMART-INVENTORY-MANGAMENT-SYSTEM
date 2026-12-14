import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, createApp } from '../app.js';
import { prisma } from '../lib/db.js';
import { parsePagination } from '../lib/paginate.js';

describe('Backend hardening, validation, rate limits & permissions', () => {
  let adminToken = '';
  let staffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';
  let categoryId = '';
  let unitId = '';
  let itemId = '';

  beforeAll(async () => {
    const [adminLogin, staffLogin, mainWh, storeA, category, unit, item] = await Promise.all([
      request(app)
        .post('/api/v1/auth/login')
        .set('X-Client', 'mobile')
        .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' }),
      request(app)
        .post('/api/v1/auth/login')
        .set('X-Client', 'mobile')
        .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' }),
      prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } }),
      prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } }),
      prisma.category.findFirstOrThrow(),
      prisma.unit.findFirstOrThrow(),
      prisma.item.findFirstOrThrow({ where: { archived: false } }),
    ]);

    adminToken = adminLogin.body.data.accessToken as string;
    staffToken = staffLogin.body.data.accessToken as string;
    mainWarehouseId = mainWh.id;
    storeAId = storeA.id;
    categoryId = category.id;
    unitId = unit.id;
    itemId = item.id;
  });

  it('caps pagination parameters at MAX_LIMIT=100 and MAX_PAGE=10000', () => {
    expect(parsePagination({ page: '0', limit: '-5' })).toEqual({ page: 1, limit: 20, skip: 0 });
    expect(parsePagination({ page: '999999', limit: '500' })).toEqual({
      page: 10000,
      limit: 100,
      skip: 999900,
    });
  });

  it('returns X-Request-Id and rejects invalid UUID params/queries with field details', async () => {
    const badPath = await request(app)
      .get('/api/v1/items/not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badPath.headers['x-request-id']).toBeTruthy();
    expect(badPath.status).toBe(400);
    expect(badPath.body.error.code).toBe('VALIDATION_ERROR');
    expect(badPath.body.error.details[0]?.field).toBe('id');

    const badNotif = await request(app)
      .post('/api/v1/notifications/bad-uuid/read')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badNotif.status).toBe(400);
    expect(badNotif.body.error.details[0]?.field).toBe('id');

    const badQuery = await request(app)
      .get('/api/v1/dashboard/summary?locationId=not-a-uuid')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed JSON and oversized payloads safely', async () => {
    const malformed = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('{"sku":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');
    expect(malformed.body.error.details[0]?.field).toBe('body');

    const hugeNote = 'x'.repeat(270 * 1024);
    const oversized = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty: 1 }],
        note: hugeNote,
      });
    expect(oversized.status).toBe(400);
    expect(oversized.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates user email, phone, and password complexity with field-level details', async () => {
    const validPermissions = {
      viewCost: false,
      editItems: false,
      createTransfers: false,
      exportData: false,
      printLabels: true,
      approveSmallAdjustments: false,
      approvalLimitQty: 5,
    };

    const badEmail = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: '   ',
        email: 'not-an-email',
        phone: 'abc',
        role: 'STAFF',
        permissions: validPermissions,
        locationIds: [mainWarehouseId],
      });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.error.code).toBe('VALIDATION_ERROR');

    const badPhone = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Valid User',
        email: `valid-phone-test-${Date.now()}@smartinventory.local`,
        phone: 'not-a-phone',
        role: 'STAFF',
        permissions: validPermissions,
        locationIds: [mainWarehouseId],
      });
    expect(badPhone.status).toBe(400);
    expect(badPhone.body.error.details).toEqual([
      { field: 'phone', message: expect.any(String) },
    ]);

    const weakPw = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ currentPassword: 'Staff@1234', newPassword: 'weak' });
    expect(weakPw.status).toBe(400);
    expect(weakPw.body.error.details[0]?.field).toBe('newPassword');
  });

  it('validates quantities (positive, <= 3 decimals, bounds), money strings, and reorder rules', async () => {
    const zeroQty = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 0 }] });
    expect(zeroQty.status).toBe(400);

    const fourDecimals = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 1.2345 }] });
    expect(fourDecimals.status).toBe(400);
    expect(fourDecimals.body.error.details[0]?.field).toBe('lines.0.qty');

    const hugeQty = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 1000001 }] });
    expect(hugeQty.status).toBe(400);
    expect(hugeQty.body.error.details[0]?.field).toBe('lines.0.qty');

    const badUrl = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `VAL-${Date.now()}`,
        name: 'Bad URL Item',
        categoryId,
        unitId,
        imageUrl: 'javascript:alert(1)',
      });
    expect(badUrl.status).toBe(400);
    expect(badUrl.body.error.details[0]?.field).toBe('imageUrl');

    const badReorder = await request(app)
      .put(`/api/v1/items/${itemId}/reorder-rules`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rules: [{ locationId: mainWarehouseId, min: 20, max: 10, reorderLevel: 5 }],
      });
    expect(badReorder.status).toBe(400);
    expect(badReorder.body.error.details[0]?.field).toBe('rules.0.max');

    const badDateRange = await request(app)
      .get('/api/v1/stock/movements?from=2026-12-20T00:00:00Z&to=2026-12-10T00:00:00Z')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badDateRange.status).toBe(400);
    expect(badDateRange.body.error.details[0]?.field).toBe('from');
  });

  it('enforces RBAC permissions and location scope across admin/staff routes', async () => {
    const checks = [
      request(app).get('/api/v1/users').set('Authorization', `Bearer ${staffToken}`),
      request(app).get('/api/v1/dashboard/summary').set('Authorization', `Bearer ${staffToken}`),
      request(app).get('/api/v1/reports/stock.csv').set('Authorization', `Bearer ${staffToken}`),
      request(app)
        .post('/api/v1/locations')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ name: 'Unauthorized Loc', code: 'UNAUTH', type: 'STORE' }),
      request(app)
        .put('/api/v1/settings')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          transferApprovalQty: 10,
          adjustmentApprovalQty: 5,
          photoRequiredAboveQty: 3,
          reasonCodes: [],
        }),
      request(app)
        .post('/api/v1/items')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ sku: 'NOPE-1', name: 'Nope', categoryId, unitId }),
    ];
    const results = await Promise.all(checks);
    for (const res of results) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    const crossLocStockIn = await request(app)
      .post('/api/v1/stock/in')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: storeAId, lines: [{ itemId, qty: 1 }] });
    expect(crossLocStockIn.status).toBe(403);
    expect(crossLocStockIn.body.error.code).toBe('LOCATION_FORBIDDEN');
  });

  it('rate limits excessive API requests cleanly with 429 RATE_LIMITED', async () => {
    const limitedApp = createApp({ apiRateLimitMax: 2, apiRateLimitWindowMs: 60_000 });
    const first = await request(limitedApp)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`);
    const second = await request(limitedApp)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`);
    const third = await request(limitedApp)
      .get('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
  });
});
