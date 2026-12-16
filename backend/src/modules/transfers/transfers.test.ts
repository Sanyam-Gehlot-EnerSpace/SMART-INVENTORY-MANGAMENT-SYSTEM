import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Transfers module (/api/v1/transfers)', () => {
  let adminToken = '';
  let adminUserId = '';
  let staffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';
  let binA1Id = '';
  let categoryId = '';
  let unitId = '';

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

    const wh = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    const store = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    mainWarehouseId = wh.id;
    storeAId = store.id;

    const bin = await prisma.bin.findUniqueOrThrow({
      where: { locationId_code: { locationId: mainWarehouseId, code: 'A-01-01' } },
    });
    binA1Id = bin.id;

    categoryId = (await prisma.category.findFirstOrThrow()).id;
    unitId = (await prisma.unit.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createItemWithWhStock(qty: number) {
    const suffix = `${Date.now()}-${crypto.randomInt(1000, 9999)}`;
    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `TRF-SKU-${suffix}`,
        name: `Transfer Item ${suffix}`,
        categoryId,
        unitId,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.id as string;

    const openRes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        locationId: mainWarehouseId,
        lines: [{ itemId, qty, binId: binA1Id }],
      });
    expect(openRes.status).toBe(201);
    return itemId;
  }

  async function getLocationSummary(itemId: string, locationId: string) {
    const res = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${locationId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    return (res.body.data as Array<{
      onHand: number;
      reserved: number;
      available: number;
      inTransit: number;
    }>)[0];
  }

  it('defaults transferApprovalQty to 0, hides unapproved transfers from destination staff until APPROVE, enforces 409/403, auto-approves admin transfers, and notifies creator on REJECT', async () => {
    const itemId = await createItemWithWhStock(40);

    // Create a destination staff user assigned ONLY to Store A (ST-A)
    const suffix = `${Date.now()}-${crypto.randomInt(1000, 9999)}`;
    const destEmail = `dest-staff-${suffix}@smartinventory.local`;
    const passRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Store A Receiver',
        email: destEmail,
        role: 'STAFF',
        locationIds: [storeAId],
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: false,
          printLabels: false,
          approveSmallAdjustments: false,
          approvalLimitQty: 0,
        },
      });
    expect(passRes.status).toBe(201);
    const destUserId = passRes.body.data.id as string;
    const tempPass = passRes.body.data.tempPassword as string;
    await prisma.user.update({
      where: { id: destUserId },
      data: { mustChangePassword: false },
    });
    const destLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: destEmail, password: tempPass });
    const destToken = destLogin.body.data.accessToken as string;

    // Default setting transferApprovalQty should be 0
    const settingsRes = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(settingsRes.status).toBe(200);
    expect(settingsRes.body.data.transferApprovalQty).toBe(0);

    // 1. Staff at WH-MAIN creates transfer of qty 4 -> PENDING_APPROVAL + reserves source stock
    const createRes = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 4 }],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('PENDING_APPROVAL');
    const trf1Id = createRes.body.data.id as string;
    const creatorId = createRes.body.data.createdBy.id as string;

    expect(await getLocationSummary(itemId, mainWarehouseId)).toMatchObject({
      onHand: 40,
      reserved: 4,
      available: 36,
    });

    // Destination staff sees NOTHING in incoming list, tasks, transfer get, or notifications
    const destIncomingBefore = await request(app)
      .get('/api/v1/transfers?direction=in')
      .set('Authorization', `Bearer ${destToken}`);
    expect(destIncomingBefore.status).toBe(200);
    expect((destIncomingBefore.body.data as Array<{ id: string }>).some((t) => t.id === trf1Id)).toBe(false);

    const destGetBefore = await request(app)
      .get(`/api/v1/transfers/${trf1Id}`)
      .set('Authorization', `Bearer ${destToken}`);
    expect(destGetBefore.status).toBe(403);

    const destTasksBefore = await request(app)
      .get('/api/v1/tasks/my')
      .set('Authorization', `Bearer ${destToken}`);
    expect(destTasksBefore.status).toBe(200);
    expect((destTasksBefore.body.data as Array<{ refId: string }>).some((t) => t.refId === trf1Id)).toBe(false);

    const destNotifBefore = await prisma.notification.findFirst({
      where: { userId: destUserId, refId: trf1Id },
    });
    expect(destNotifBefore).toBeNull();

    // Receive on PENDING_APPROVAL transfer fails with 409 INVALID_STATE
    const earlyReceive = await request(app)
      .post(`/api/v1/transfers/${trf1Id}/receive`)
      .set('Authorization', `Bearer ${destToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 4 }] });
    expect(earlyReceive.status).toBe(409);
    expect(earlyReceive.body.error.code).toBe('INVALID_STATE');

    // Admin approves -> becomes IN_TRANSIT, deducts WH-MAIN, notifies destination staff
    const approveRes = await request(app)
      .post(`/api/v1/transfers/${trf1Id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE', comment: 'Dispatched' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('IN_TRANSIT');

    const destIncomingAfter = await request(app)
      .get('/api/v1/transfers?direction=in')
      .set('Authorization', `Bearer ${destToken}`);
    expect((destIncomingAfter.body.data as Array<{ id: string }>).some((t) => t.id === trf1Id)).toBe(true);

    const destTasksAfter = await request(app)
      .get('/api/v1/tasks/my')
      .set('Authorization', `Bearer ${destToken}`);
    expect((destTasksAfter.body.data as Array<{ refId: string }>).some((t) => t.refId === trf1Id)).toBe(true);

    const destNotifAfter = await prisma.notification.findFirst({
      where: { userId: destUserId, type: 'TRANSFER_INCOMING', refId: trf1Id },
    });
    expect(destNotifAfter).not.toBeNull();

    // Source WH-MAIN staff is NOT assigned to Store A -> 403 LOCATION_FORBIDDEN
    const staffReceiveForbidden = await request(app)
      .post(`/api/v1/transfers/${trf1Id}/receive`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 4 }] });
    expect(staffReceiveForbidden.status).toBe(403);
    expect(staffReceiveForbidden.body.error.code).toBe('LOCATION_FORBIDDEN');

    // Assigned destination staff receives at Store A -> RECEIVED
    const destReceive = await request(app)
      .post(`/api/v1/transfers/${trf1Id}/receive`)
      .set('Authorization', `Bearer ${destToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 4 }] });
    expect(destReceive.status).toBe(200);
    expect(destReceive.body.data.status).toBe('RECEIVED');

    expect((await getLocationSummary(itemId, mainWarehouseId))?.onHand).toBe(36);
    expect((await getLocationSummary(itemId, storeAId))?.onHand).toBe(4);

    // 2. Reject flow: staff creates transfer -> admin rejects -> releases reservation & notifies creator
    const trfRejectCreate = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 6 }],
      });
    expect(trfRejectCreate.status).toBe(201);
    const trfRejectId = trfRejectCreate.body.data.id as string;

    const rejectRes = await request(app)
      .post(`/api/v1/transfers/${trfRejectId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'REJECT', comment: 'Hold stock for local order' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');

    expect(await getLocationSummary(itemId, mainWarehouseId)).toMatchObject({
      onHand: 36,
      reserved: 0,
      available: 36,
    });
    const creatorRejectNotif = await prisma.notification.findFirst({
      where: { userId: creatorId, type: 'REQUEST_DECIDED', refId: trfRejectId },
    });
    expect(creatorRejectNotif).not.toBeNull();
    expect(creatorRejectNotif?.title).toContain('rejected');

    // 3. Admin-created transfer counts as approved immediately (IN_TRANSIT)
    const adminCreate = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 5 }],
      });
    expect(adminCreate.status).toBe(201);
    expect(adminCreate.body.data.status).toBe('IN_TRANSIT');
    expect((await getLocationSummary(itemId, mainWarehouseId))?.onHand).toBe(31);
  });

  it('requires approval above transferApprovalQty, handles rejection, short-receive MISMATCH, and ADJUST_SOURCE / ACCEPT resolution', async () => {
    const itemId = await createItemWithWhStock(50);

    // 1. Large transfer (25 > 20) starts PENDING_APPROVAL and reserves source stock
    const trf1Res = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 25 }],
      });
    expect(trf1Res.status).toBe(201);
    expect(trf1Res.body.data.status).toBe('PENDING_APPROVAL');
    const trf1Id = trf1Res.body.data.id as string;

    expect(await getLocationSummary(itemId, mainWarehouseId)).toMatchObject({
      onHand: 50,
      reserved: 25,
      available: 25,
    });

    // Reject releases reservation
    const rejectRes = await request(app)
      .post(`/api/v1/transfers/${trf1Id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'REJECT', comment: 'Not needed yet' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('REJECTED');

    expect(await getLocationSummary(itemId, mainWarehouseId)).toMatchObject({
      onHand: 50,
      reserved: 0,
      available: 50,
    });

    // 2. Second large transfer (22 > 20) -> Approve -> Short receive (18) -> MISMATCH -> ADJUST_SOURCE
    const trf2Res = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 22 }],
      });
    expect(trf2Res.status).toBe(201);
    const trf2Id = trf2Res.body.data.id as string;

    // Staff cannot approve transfer
    const staffDecide = await request(app)
      .post(`/api/v1/transfers/${trf2Id}/decision`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE' });
    expect(staffDecide.status).toBe(403);

    const approveRes = await request(app)
      .post(`/api/v1/transfers/${trf2Id}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE', comment: 'Approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('IN_TRANSIT');

    expect(await getLocationSummary(itemId, mainWarehouseId)).toMatchObject({
      onHand: 28,
      reserved: 0,
      available: 28,
    });

    // Short receive: 18 received out of 22 sent -> MISMATCH + admin notification
    const shortReceive = await request(app)
      .post(`/api/v1/transfers/${trf2Id}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 18 }] });
    expect(shortReceive.status).toBe(200);
    expect(shortReceive.body.data.status).toBe('MISMATCH');

    const mismatchNotif = await prisma.notification.findFirst({
      where: { userId: adminUserId, type: 'TRANSFER_MISMATCH', refId: trf2Id },
    });
    expect(mismatchNotif).not.toBeNull();

    // Resolve with ADJUST_SOURCE: returns 4 units to Main Warehouse (28 -> 32)
    const resolveAdjust = await request(app)
      .post(`/api/v1/transfers/${trf2Id}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ action: 'ADJUST_SOURCE', note: '4 boxes never left warehouse' });
    expect(resolveAdjust.status).toBe(200);
    expect(resolveAdjust.body.data.status).toBe('RECEIVED');

    // Sum source onHand across bins (28 in bin A-01-01 + 4 returned to default null bin = 32)
    const whBalances = await prisma.stockBalance.findMany({
      where: { itemId, locationId: mainWarehouseId },
    });
    const totalWhOnHand = whBalances.reduce((acc, b) => acc + Number(b.onHand), 0);
    expect(totalWhOnHand).toBe(32);

    // 3. Test ACCEPT resolution leaves source unchanged (Admin-created transfer counts as approved immediately)
    const trf3Res = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 5 }],
      });
    expect(trf3Res.status).toBe(201);
    expect(trf3Res.body.data.status).toBe('IN_TRANSIT');
    const trf3Id = trf3Res.body.data.id as string;

    await request(app)
      .post(`/api/v1/transfers/${trf3Id}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 4 }] });

    const resolveAccept = await request(app)
      .post(`/api/v1/transfers/${trf3Id}/resolve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ action: 'ACCEPT', note: '1 lost in transit' });
    expect(resolveAccept.status).toBe(200);
    expect(resolveAccept.body.data.status).toBe('RECEIVED');

    const whAfterAccept = await prisma.stockBalance.findMany({
      where: { itemId, locationId: mainWarehouseId },
    });
    const totalAfterAccept = whAfterAccept.reduce((acc, b) => acc + Number(b.onHand), 0);
    expect(totalAfterAccept).toBe(27);
  });

  it('prevents overselling under concurrent transfer creation and concurrent transfer approval', async () => {
    const itemId = await createItemWithWhStock(10);

    // 4 concurrent transfers of qty 4 against 10 onHand -> 2 succeed, 2 fail 409 INSUFFICIENT_STOCK
    const concurrentCreates = await Promise.all(
      Array.from({ length: 4 }, () =>
        request(app)
          .post('/api/v1/transfers')
          .set('Authorization', `Bearer ${staffToken}`)
          .set('Idempotency-Key', crypto.randomUUID())
          .send({
            fromLocationId: mainWarehouseId,
            toLocationId: storeAId,
            lines: [{ itemId, qty: 4 }],
          }),
      ),
    );
    expect(concurrentCreates.filter((r) => r.status === 201)).toHaveLength(2);
    const failedCreates = concurrentCreates.filter((r) => r.status === 409);
    expect(failedCreates).toHaveLength(2);
    for (const f of failedCreates) {
      expect(f.body.error.code).toBe('INSUFFICIENT_STOCK');
    }
    expect((await getLocationSummary(itemId, mainWarehouseId))?.available).toBe(2);

    // Concurrent approval of a single PENDING_APPROVAL transfer posts once
    const largeItemId = await createItemWithWhStock(30);
    const pendingTrf = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId: largeItemId, qty: 25 }],
      });
    expect(pendingTrf.status).toBe(201);
    const pendingId = pendingTrf.body.data.id as string;

    const [a1, a2] = await Promise.all([
      request(app)
        .post(`/api/v1/transfers/${pendingId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ decision: 'APPROVE' }),
      request(app)
        .post(`/api/v1/transfers/${pendingId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ decision: 'APPROVE' }),
    ]);

    expect([a1.status, a2.status].sort((x, y) => x - y)).toEqual([200, 409]);
    expect(await getLocationSummary(largeItemId, mainWarehouseId)).toMatchObject({
      onHand: 5,
      reserved: 0,
      available: 5,
    });
  });
});
