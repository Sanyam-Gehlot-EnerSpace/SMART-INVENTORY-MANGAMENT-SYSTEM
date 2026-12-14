import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Settings module (/api/v1/settings)', () => {
  let adminToken = '';
  let staffToken = '';
  let originalSettings: Record<string, unknown> | null = null;

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    adminToken = adminLogin.body.data.accessToken as string;

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    staffToken = staffLogin.body.data.accessToken as string;

    const getRes = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`);
    originalSettings = getRes.body.data as Record<string, unknown>;
  });

  afterAll(async () => {
    if (originalSettings) {
      await request(app)
        .put('/api/v1/settings')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(originalSettings);
    }
    await prisma.$disconnect();
  });

  it('allows any authenticated user to read settings and restricts PUT to admin', async () => {
    const staffGet = await request(app)
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffGet.status).toBe(200);
    expect(staffGet.body.data.transferApprovalQty).toBeTypeOf('number');
    expect(Array.isArray(staffGet.body.data.reasonCodes)).toBe(true);

    const staffPut = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        transferApprovalQty: 15,
        adjustmentApprovalQty: 3,
        photoRequiredAboveQty: 2,
        reasonCodes: [{ code: 'TEST', label: 'Test', appliesTo: ['ADJUSTMENT'] }],
      });
    expect(staffPut.status).toBe(403);
    expect(staffPut.body.error.code).toBe('FORBIDDEN');

    const adminPut = await request(app)
      .put('/api/v1/settings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        transferApprovalQty: 25,
        adjustmentApprovalQty: 8,
        photoRequiredAboveQty: 4,
        reasonCodes: [
          { code: 'BROKEN_IN_HANDLING', label: 'Broken during handling', appliesTo: ['DAMAGE'] },
        ],
      });
    expect(adminPut.status).toBe(200);
    expect(adminPut.body.data.transferApprovalQty).toBe(25);
    expect(adminPut.body.data.adjustmentApprovalQty).toBe(8);
    expect(adminPut.body.data.photoRequiredAboveQty).toBe(4);
  });
});
