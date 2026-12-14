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
});
