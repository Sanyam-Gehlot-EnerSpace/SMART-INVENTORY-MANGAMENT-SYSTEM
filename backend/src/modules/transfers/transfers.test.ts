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

  it('sends small transfers (<= transferApprovalQty) directly IN_TRANSIT and enforces destination scope on receive', async () => {
    const itemId = await createItemWithWhStock(30);

    // Staff at WH-MAIN creates transfer of qty 10 (<= 20) to Store A
    const createRes = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 10 }],
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('IN_TRANSIT');
    const transferId = createRes.body.data.id as string;

    expect((await getLocationSummary(itemId, mainWarehouseId))?.onHand).toBe(20);

    // Staff is NOT assigned to Store A -> 403 LOCATION_FORBIDDEN when trying to receive at Store A
    const staffReceiveForbidden = await request(app)
      .post(`/api/v1/transfers/${transferId}/receive`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 10 }] });
    expect(staffReceiveForbidden.status).toBe(403);
    expect(staffReceiveForbidden.body.error.code).toBe('LOCATION_FORBIDDEN');

    // Admin receives full qty at Store A -> RECEIVED
    const adminReceive = await request(app)
      .post(`/api/v1/transfers/${transferId}/receive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ lines: [{ itemId, receivedQty: 10 }] });
    expect(adminReceive.status).toBe(200);
    expect(adminReceive.body.data.status).toBe('RECEIVED');

    const destStock = await getLocationSummary(itemId, storeAId);
    expect(destStock?.onHand).toBe(10);
    expect(destStock?.inTransit).toBe(0);

    const trfAudits = await prisma.auditLog.findMany({
      where: { entity: 'transfer', entityId: transferId },
    });
    expect(trfAudits.map((a) => a.action)).toEqual(
      expect.arrayContaining(['TRANSFER_CREATED', 'TRANSFER_RECEIVED']),
    );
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

    // 3. Test ACCEPT resolution leaves source unchanged
    const trf3Res = await request(app)
      .post('/api/v1/transfers')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        fromLocationId: mainWarehouseId,
        toLocationId: storeAId,
        lines: [{ itemId, qty: 5 }],
      });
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
    expect((await getLocationSummary(itemId, mainWarehouseId))?.onHand).toBe(2);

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
