import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Requests & Approvals module (/api/v1/requests)', () => {
  let adminToken = '';
  let staffToken = '';
  let mainWarehouseId = '';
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

    const wh = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    mainWarehouseId = wh.id;
    categoryId = (await prisma.category.findFirstOrThrow()).id;
    unitId = (await prisma.unit.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createSeededStockItem(qty: number) {
    const suffix = `${Date.now()}-${crypto.randomInt(1000, 9999)}`;
    const itemRes = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `REQ-SKU-${suffix}`,
        name: `Req Item ${suffix}`,
        categoryId,
        unitId,
      });
    expect(itemRes.status).toBe(201);
    const itemId = itemRes.body.data.id as string;

    const openRes = await request(app)
      .post('/api/v1/stock/opening')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ locationId: mainWarehouseId, lines: [{ itemId, qty }] });
    expect(openRes.status).toBe(201);
    return itemId;
  }

  async function getBalance(itemId: string) {
    const res = await request(app)
      .get(`/api/v1/stock?itemId=${itemId}&locationId=${mainWarehouseId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    return res.body.data[0] as { onHand: number; available: number; damaged: number };
  }

  it('enforces ADJUSTMENT rules: no stock change until approval, no self-approval, send-back & resubmit', async () => {
    const itemId = await createSeededStockItem(20);

    // Staff submits ADJUSTMENT -> systemQty stripped for staff, stock unchanged
    const createRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'ADJUSTMENT',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: -3,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
        note: 'Counted 17',
      });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.data.id as string;
    expect('systemQty' in createRes.body.data).toBe(false);

    expect((await getBalance(itemId)).onHand).toBe(20);

    // Admin sees systemQty
    const adminGet = await request(app)
      .get(`/api/v1/requests/${reqId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.systemQty).toBe(20);

    // SEND_BACK requires comment
    const sendBackNoComment = await request(app)
      .post(`/api/v1/requests/${reqId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'SEND_BACK' });
    expect(sendBackNoComment.status).toBe(422);
    expect(sendBackNoComment.body.error.code).toBe('REASON_REQUIRED');

    const sendBackOk = await request(app)
      .post(`/api/v1/requests/${reqId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'SEND_BACK', comment: 'Recount again' });
    expect(sendBackOk.status).toBe(200);
    expect(sendBackOk.body.data.status).toBe('SENT_BACK');

    // Staff resubmits as PENDING
    const resubmit = await request(app)
      .put(`/api/v1/requests/${reqId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        type: 'ADJUSTMENT',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: -2,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
        note: 'Recounted 18',
      });
    expect(resubmit.status).toBe(200);
    expect(resubmit.body.data.status).toBe('PENDING');

    // Admin approves -> stock updates to 18
    const approveRes = await request(app)
      .post(`/api/v1/requests/${reqId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE', comment: 'Approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('APPROVED');
    expect((await getBalance(itemId)).onHand).toBe(18);

    // Self-approval test: admin creates own request and attempts to decide on it -> 422 SELF_APPROVAL
    const ownReq = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'ADJUSTMENT',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: -1,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(ownReq.status).toBe(201);

    const selfApprove = await request(app)
      .post(`/api/v1/requests/${ownReq.body.data.id as string}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE' });
    expect(selfApprove.status).toBe(422);
    expect(selfApprove.body.error.code).toBe('SELF_APPROVAL');
  });

  it('enforces DAMAGE/EXPIRED hold on submit, keep on send-back, replace on resubmit, release on reject/cancel, write-off on approve, R2 positive qtyDelta, and photo threshold', async () => {
    const itemId = await createSeededStockItem(20);

    // R2: DAMAGE with negative qtyDelta -> 400 VALIDATION_ERROR; NEW_ITEM with qtyDelta -> 400 VALIDATION_ERROR
    const negDamage = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'DAMAGE',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: -2,
        reasonCode: 'BROKEN_IN_HANDLING',
      });
    expect(negDamage.status).toBe(400);
    expect(negDamage.body.error.code).toBe('VALIDATION_ERROR');

    const newItemWithQty = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'NEW_ITEM',
        locationId: mainWarehouseId,
        qtyDelta: 1,
        newItem: { name: 'Bad New Item', categoryId, unitId },
      });
    expect(newItemWithQty.status).toBe(400);
    expect(newItemWithQty.body.error.code).toBe('VALIDATION_ERROR');

    // Qty 4 > photoRequiredAboveQty (3) without photo -> 409 PHOTO_REQUIRED
    const noPhoto = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'DAMAGE',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: 4,
        reasonCode: 'BROKEN_IN_HANDLING',
      });
    expect(noPhoto.status).toBe(409);
    expect(noPhoto.body.error.code).toBe('PHOTO_REQUIRED');

    // Submit DAMAGE 4 (positive qtyDelta per R2) with photo -> available drops 20 -> 16, damaged becomes 4
    const dmgSubmit = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'DAMAGE',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: 4,
        reasonCode: 'BROKEN_IN_HANDLING',
        photoUrls: ['/uploads/damage-proof.jpg'],
      });
    expect(dmgSubmit.status).toBe(201);
    expect(dmgSubmit.body.data.qtyDelta).toBe(4);
    const dmgId = dmgSubmit.body.data.id as string;
    expect(await getBalance(itemId)).toMatchObject({ onHand: 16, available: 16, damaged: 4 });

    // Send back keeps it held in damaged
    const sendBack = await request(app)
      .post(`/api/v1/requests/${dmgId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'SEND_BACK', comment: 'Need clearer photo' });
    expect(sendBack.status).toBe(200);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 16, available: 16, damaged: 4 });

    // R3: Resubmit with changed quantity (4 -> 2) replaces held damaged qty (16 -> 18 available, 4 -> 2 damaged)
    const resubmitDmg = await request(app)
      .put(`/api/v1/requests/${dmgId}`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        type: 'DAMAGE',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: 2,
        reasonCode: 'BROKEN_IN_HANDLING',
        photoUrls: ['/uploads/damage-proof-2.jpg'],
      });
    expect(resubmitDmg.status).toBe(200);
    expect(resubmitDmg.body.data.qtyDelta).toBe(2);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 18, available: 18, damaged: 2 });

    // Reject -> moves back from damaged -> available (20 available, 0 damaged)
    const rejectRes = await request(app)
      .post(`/api/v1/requests/${dmgId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'REJECT', comment: 'Still usable' });
    expect(rejectRes.status).toBe(200);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 20, available: 20, damaged: 0 });

    // Submit EXPIRED 2 (positive qtyDelta) -> available 18, damaged 2 -> Cancel restores 20 available, 0 damaged
    const expSubmit = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'EXPIRED',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: 2,
        reasonCode: 'EXPIRED_SHELF',
      });
    expect(expSubmit.status).toBe(201);
    expect(expSubmit.body.data.qtyDelta).toBe(2);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 18, available: 18, damaged: 2 });

    const cancelRes = await request(app)
      .post(`/api/v1/requests/${expSubmit.body.data.id as string}/cancel`)
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID());
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
    expect(await getBalance(itemId)).toMatchObject({ onHand: 20, available: 20, damaged: 0 });

    // Submit DAMAGE 3 (positive qtyDelta) -> Approve writes it off (17 available, 0 damaged)
    const dmgApproveSubmit = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'DAMAGE',
        locationId: mainWarehouseId,
        itemId,
        qtyDelta: 3,
        reasonCode: 'BROKEN_IN_HANDLING',
      });
    expect(dmgApproveSubmit.status).toBe(201);
    expect(dmgApproveSubmit.body.data.qtyDelta).toBe(3);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 17, available: 17, damaged: 3 });

    const dmgApproveId = dmgApproveSubmit.body.data.id as string;
    const approveDmg = await request(app)
      .post(`/api/v1/requests/${dmgApproveId}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE', comment: 'Written off' });
    expect(approveDmg.status).toBe(200);
    expect(await getBalance(itemId)).toMatchObject({ onHand: 17, available: 17, damaged: 0 });

    const ledgerSum = await prisma.stockMovement.aggregate({
      where: { itemId, locationId: mainWarehouseId },
      _sum: { qty: true },
    });
    expect(Number(ledgerSum._sum.qty ?? 0)).toBe(17);

    // C4.9: Audit logs recorded for request creation and decision
    const audits = await prisma.auditLog.findMany({
      where: { entity: 'request', entityId: dmgApproveId },
    });
    expect(audits.map((a) => a.action)).toEqual(
      expect.arrayContaining(['REQUEST_CREATED', 'REQUEST_DECIDED']),
    );
  });

  it('links admin-created item on NEW_ITEM approval (R6) and rejects concurrent double-approval', async () => {
    const suffix = Date.now();
    const barcode = `66${String(suffix).slice(-11)}`;
    const itemName = `Requested Gloves ${suffix}`;

    const newItemReq = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'NEW_ITEM',
        locationId: mainWarehouseId,
        newItem: {
          name: itemName,
          categoryId,
          unitId,
          barcode,
        },
      });
    expect(newItemReq.status).toBe(201);

    // R6: Admin creates item via POST /items first, then approves request
    const createdByAdmin = await request(app)
      .post('/api/v1/items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `REQ-PRE-${suffix}`,
        name: itemName,
        barcode,
        categoryId,
        unitId,
      });
    expect(createdByAdmin.status).toBe(201);
    const createdItemId = createdByAdmin.body.data.id as string;

    const approveNew = await request(app)
      .post(`/api/v1/requests/${newItemReq.body.data.id as string}/decision`)
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({ decision: 'APPROVE' });
    expect(approveNew.status).toBe(200);
    expect(approveNew.body.data.itemId).toBe(createdItemId);

    // C4.5: Concurrent request approvals (distinct Idempotency-Keys) post once
    const stockItemId = await createSeededStockItem(20);
    const adjReq = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Idempotency-Key', crypto.randomUUID())
      .send({
        type: 'ADJUSTMENT',
        locationId: mainWarehouseId,
        itemId: stockItemId,
        qtyDelta: -2,
        reasonCode: 'CYCLE_COUNT_VARIANCE',
      });
    expect(adjReq.status).toBe(201);
    const adjId = adjReq.body.data.id as string;

    const [d1, d2] = await Promise.all([
      request(app)
        .post(`/api/v1/requests/${adjId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ decision: 'APPROVE' }),
      request(app)
        .post(`/api/v1/requests/${adjId}/decision`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Idempotency-Key', crypto.randomUUID())
        .send({ decision: 'APPROVE' }),
    ]);

    const statuses = [d1.status, d2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    expect((await getBalance(stockItemId)).onHand).toBe(18);
  });
});
