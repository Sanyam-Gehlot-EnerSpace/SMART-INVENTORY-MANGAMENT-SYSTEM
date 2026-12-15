import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Tasks & Notifications modules (/api/v1/tasks, /api/v1/notifications)', () => {
  let adminToken = '';
  let staffToken = '';
  let staffUserId = '';
  let mainWarehouseId = '';
  let storeAId = '';
  let categoryId = '';
  let unitId = '';

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    adminToken = adminLogin.body.data.accessToken as string;

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    staffToken = staffLogin.body.data.accessToken as string;
    staffUserId = staffLogin.body.data.user.id as string;

    mainWarehouseId = (await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } })).id;
    storeAId = (await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } })).id;
    categoryId = (await prisma.category.findFirstOrThrow()).id;
    unitId = (await prisma.unit.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('lists incoming transfers and sent-back requests in /tasks/my for staff', async () => {
    const suffix = `${Date.now()}-${crypto.randomInt(100, 999)}`;
    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `TSK-SKU-${suffix}`,
        name: `Task Item ${suffix}`,
        categoryId,
        unitId,
      });
    const itemId = itemRes.body.data.id as string;

    await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: storeAId, lines: [{ itemId, qty: 20 }] });

    // Create an IN_TRANSIT transfer from Store A -> Main Warehouse (staff's assigned location)
    const trfRes = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: storeAId,
        toLocationId: mainWarehouseId,
        lines: [{ itemId, qty: 5 }],
      });
    expect(trfRes.status).toBe(201);
    const trfId = trfRes.body.data.id as string;

    // Create a request by staff and send it back -> FIX_REQUEST task
    const reqRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'ADJUSTMENT',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: -1,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(reqRes.status).toBe(201);
    const reqId = reqRes.body.data.id as string;

    await request(app)
      .post(`/api/v1/requests/${reqId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'SEND_BACK', comment: 'Verify bin' });

    const tasksRes = await request(app)
      .get('/api/v1/tasks/my')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(tasksRes.status).toBe(200);
    const tasks = tasksRes.body.data as Array<{
      type: string;
      refId: string;
      locationId: string;
      priority: string;
    }>;

    const receiveTask = tasks.find((t) => t.type === 'RECEIVE_TRANSFER' && t.refId === trfId);
    expect(receiveTask).toBeDefined();
    expect(receiveTask?.locationId).toBe(mainWarehouseId);
    expect(receiveTask?.priority).toBe('HIGH');

    const fixTask = tasks.find((t) => t.type === 'FIX_REQUEST' && t.refId === reqId);
    expect(fixTask).toBeDefined();
    expect(fixTask?.priority).toBe('NORMAL');
  });

  it('lists notifications with unread filter and marks notification read for owner only', async () => {
    const unreadRes = await request(app)
      .get('/api/v1/notifications?unread=true')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(unreadRes.status).toBe(200);
    expect(unreadRes.body.data.length).toBeGreaterThanOrEqual(1);
    const notifId = unreadRes.body.data[0].id as string;
    expect(unreadRes.body.data[0].read).toBe(false);

    // Admin cannot mark staff's notification read (404)
    const otherUserRead = await request(app)
      .post(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(otherUserRead.status).toBe(404);

    // Staff marks own notification read
    const readRes = await request(app)
      .post(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.read).toBe(true);

    const dbNotif = await prisma.notification.findUniqueOrThrow({ where: { id: notifId } });
    expect(dbNotif.userId).toBe(staffUserId);
    expect(dbNotif.read).toBe(true);
  });

  it('creates every notification event for the exact target recipients and excludes unrelated location users', async () => {
    const suffix = `${Date.now()}-${crypto.randomInt(100, 999)}`;

    // Create a second staff user assigned ONLY to Store A (unrelated to WH-MAIN transfers/low-stock)
    const storeStaffEmail = `store-staff-${suffix}@smartinventory.local`;
    const createStoreStaff = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Store Staff Alpha',
        email: storeStaffEmail,
        role: 'STAFF',
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: false,
          approvalLimitQty: 5,
        },
        locationIds: [storeAId],
      });
    expect(createStoreStaff.status).toBe(201);
    const storeStaffId = createStoreStaff.body.data.id as string;

    try {
      const itemRes = await request(app)
        .post('/api/v1/items')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          sku: `NTF-SKU-${suffix}`,
          name: `Notif Drill ${suffix}`,
          categoryId,
          unitId,
        });
      const itemId = itemRes.body.data.id as string;

      await request(app)
        .post('/api/v1/stock/opening')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 20 }] });

      await request(app)
        .post('/api/v1/stock/opening')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ locationId: storeAId, lines: [{ itemId, qty: 30 }] });

      // Set reorder rule ONLY on WH-MAIN (reorderLevel = 15)
      await request(app)
        .put(`/api/v1/items/${itemId}/reorder-rules`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          rules: [{ locationId: mainWarehouseId, min: 5, max: 50, reorderLevel: 15 }],
        });

      // 1. Large transfer from WH-MAIN -> ST-A reserves 10 units -> available becomes 10 <= 15 => triggers LOW_STOCK on WH-MAIN staff & admins ONLY!
      const largeTransfer = await request(app)
        .post('/api/v1/transfers')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          fromLocationId: mainWarehouseId,
          toLocationId: storeAId,
          lines: [{ itemId, qty: 10 }],
        });
      expect(largeTransfer.status).toBe(201);

      const whStaffLow = await prisma.notification.findFirst({
        where: { userId: staffUserId, type: 'LOW_STOCK', refId: itemId },
      });
      const storeStaffLow = await prisma.notification.findFirst({
        where: { userId: storeStaffId, type: 'LOW_STOCK', refId: itemId },
      });
      expect(whStaffLow).not.toBeNull();
      expect(storeStaffLow).toBeNull();

      // 2. Staff manual receipt notifies admins ONLY (not storeStaff)
      const manualIn = await request(app)
        .post('/api/v1/stock/in')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ locationId: mainWarehouseId, lines: [{ itemId, qty: 2 }] });
      expect(manualIn.status).toBe(201);
      const adminManual = await prisma.notification.findFirst({
        where: {
          type: 'MANUAL_RECEIPT',
          user: { role: 'ADMIN' },
          body: { contains: 'Main Warehouse' },
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(adminManual).not.toBeNull();

      // 3. Staff adjustment request -> REQUEST_PENDING for admin; decision -> REQUEST_DECIDED for requester only
      const reqCreate = await request(app)
        .post('/api/v1/requests')
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          type: 'ADJUSTMENT',
          locationId: mainWarehouseId,
          itemId,
          qtyDelta: 1,
          reasonCode: 'CYCLE_COUNT',
          note: `Audit ${suffix}`,
        });
      expect(reqCreate.status).toBe(201);
      const reqId = reqCreate.body.data.id as string;

      const adminPending = await prisma.notification.findFirst({
        where: { type: 'REQUEST_PENDING', refId: reqId },
      });
      expect(adminPending).not.toBeNull();

      const decideRes = await request(app)
        .post(`/api/v1/requests/${reqId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ decision: 'APPROVE' });
      expect(decideRes.status).toBe(200);

      const requesterDecided = await prisma.notification.findFirst({
        where: { userId: staffUserId, type: 'REQUEST_DECIDED', refId: reqId },
      });
      const otherDecided = await prisma.notification.findFirst({
        where: { userId: storeStaffId, type: 'REQUEST_DECIDED', refId: reqId },
      });
      expect(requesterDecided).not.toBeNull();
      expect(otherDecided).toBeNull();

      // 4. Incoming transfer ST-A -> WH-MAIN notifies WH-MAIN staff only (not ST-A staff)
      //    and mismatch receive notifies Admin
      const trf = await request(app)
        .post('/api/v1/transfers')
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          fromLocationId: storeAId,
          toLocationId: mainWarehouseId,
          lines: [{ itemId, qty: 3 }],
        });
      expect(trf.status).toBe(201);
      const trfId = trf.body.data.id as string;

      const whIncoming = await prisma.notification.findFirst({
        where: { userId: staffUserId, type: 'TRANSFER_INCOMING', refId: trfId },
      });
      const storeIncoming = await prisma.notification.findFirst({
        where: { userId: storeStaffId, type: 'TRANSFER_INCOMING', refId: trfId },
      });
      expect(whIncoming).not.toBeNull();
      expect(storeIncoming).toBeNull();

      const shortRecv = await request(app)
        .post(`/api/v1/transfers/${trfId}/receive`)
        .set('Authorization', `Bearer ${staffToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({
          lines: [{ itemId, receivedQty: 2 }],
        });
      expect(shortRecv.status).toBe(200);

      const adminMismatch = await prisma.notification.findFirst({
        where: { type: 'TRANSFER_MISMATCH', refId: trfId },
      });
      expect(adminMismatch).not.toBeNull();
    } finally {
      await prisma.user.deleteMany({ where: { id: storeStaffId } });
    }
  });
});
