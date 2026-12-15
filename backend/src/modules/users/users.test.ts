import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Users module & immediate session invalidation (/api/v1/users)', () => {
  let adminToken = '';
  let staffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@smartinventory.local', password: 'Admin@1234' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken as string;

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    expect(staffLogin.status).toBe(200);
    staffToken = staffLogin.body.data.accessToken as string;

    const wh = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });
    const store = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    mainWarehouseId = wh.id;
    storeAId = store.id;
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('rejects unauthenticated and non-admin requests across /users routes', async () => {
    const unauthList = await request(app).get('/api/v1/users');
    expect(unauthList.status).toBe(401);
    expect(unauthList.body.error.code).toBe('UNAUTHENTICATED');

    const unauthCreate = await request(app).post('/api/v1/users').send({
      name: 'Blocked',
      email: 'blocked@smartinventory.local',
      role: 'STAFF',
      permissions: {
        viewCost: false,
        editItems: false,
        createTransfers: false,
        exportData: false,
        printLabels: false,
        approveSmallAdjustments: false,
        approvalLimitQty: 0,
      },
      locationIds: [],
    });
    expect(unauthCreate.status).toBe(401);

    const staffList = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffList.status).toBe(403);
    expect(staffList.body.error.code).toBe('FORBIDDEN');

    const staffCreate = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Denied',
        email: 'denied@smartinventory.local',
        role: 'STAFF',
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: false,
          exportData: false,
          printLabels: false,
          approveSmallAdjustments: false,
          approvalLimitQty: 0,
        },
        locationIds: [],
      });
    expect(staffCreate.status).toBe(403);
    expect(staffCreate.body.error.code).toBe('FORBIDDEN');
  });

  it('supports full admin user lifecycle and immediate deactivation/block/force-logout', async () => {
    const suffix = Date.now();
    const email = `managed-${suffix}@smartinventory.local`;
    const phone = `+9197${String(suffix).slice(-8)}`;

    // Create user
    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Managed Staff',
        email,
        phone,
        role: 'STAFF',
        permissions: {
          viewCost: false,
          editItems: true,
          createTransfers: true,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 3,
        },
        locationIds: [mainWarehouseId],
      });

    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.id as string;
    const tempPassword = createRes.body.data.tempPassword as string;
    createdUserIds.push(createdId);
    expect(tempPassword.length).toBeGreaterThanOrEqual(8);
    expect(createRes.body.data.mustChangePassword).toBe(true);
    expect(createRes.body.data.phone).toMatch(/^[6-9][0-9]{9}$/);
    expect(createRes.body.data.locationIds).toEqual([mainWarehouseId]);

    // Duplicate email returns 409 DUPLICATE_EMAIL
    const dupRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Dup User',
        email,
        role: 'STAFF',
        permissions: createRes.body.data.permissions,
        locationIds: [mainWarehouseId],
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_EMAIL');

    // List & search
    const listRes = await request(app)
      .get(`/api/v1/users?q=${encodeURIComponent(email)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.meta.total).toBe(1);

    // Get by ID
    const getRes = await request(app)
      .get(`/api/v1/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(createdId);

    // Log in as new user and change temporary password
    const userLogin1 = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'mobile')
      .send({ identifier: email, password: tempPassword });
    expect(userLogin1.status).toBe(200);
    const userToken1 = userLogin1.body.data.accessToken as string;
    const userRefresh1 = userLogin1.body.data.refreshToken as string;

    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${userToken1}`)
      .send({ currentPassword: tempPassword, newPassword: 'ChangedPass@123' });
    expect(changeRes.status).toBe(204);

    // Force-logout takes effect on the very next request
    const forceLogoutRes = await request(app)
      .post(`/api/v1/users/${createdId}/force-logout`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(forceLogoutRes.status).toBe(204);

    const meAfterForceLogout = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken1}`);
    expect(meAfterForceLogout.status).toBe(401);

    const refreshAfterForceLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: userRefresh1 });
    expect(refreshAfterForceLogout.status).toBe(401);

    // Log in again, then deactivate user -> takes effect on next request
    const userLogin2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'ChangedPass@123' });
    expect(userLogin2.status).toBe(200);
    const userToken2 = userLogin2.body.data.accessToken as string;

    const patchRes = await request(app)
      .patch(`/api/v1/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE', phone: '', locationIds: [mainWarehouseId, storeAId] });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('INACTIVE');
    expect(patchRes.body.data.phone).toBeUndefined();
    expect(patchRes.body.data.locationIds).toHaveLength(2);

    const meAfterDeactivate = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userToken2}`);
    expect(meAfterDeactivate.status).toBe(401);

    // Blocked user cannot log in
    const blockRes = await request(app)
      .patch(`/api/v1/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'BLOCKED' });
    expect(blockRes.status).toBe(200);

    const loginWhenBlocked = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'ChangedPass@123' });
    expect(loginWhenBlocked.status).toBe(401);

    // Reactivate & reset password
    await request(app)
      .patch(`/api/v1/users/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' });

    const resetRes = await request(app)
      .post(`/api/v1/users/${createdId}/reset-password`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resetRes.status).toBe(200);
    const resetTemp = resetRes.body.data.tempPassword as string;
    expect(resetTemp.length).toBeGreaterThanOrEqual(8);

    const loginWithReset = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: resetTemp });
    expect(loginWithReset.status).toBe(200);
    expect(loginWithReset.body.data.user.mustChangePassword).toBe(true);

    // C4.9: Audit logs exist for user lifecycle
    const userAudits = await prisma.auditLog.findMany({
      where: { entity: 'user', entityId: createdId },
    });
    expect(userAudits.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        'USER_CREATED',
        'USER_FORCE_LOGOUT',
        'USER_UPDATED',
        'USER_PASSWORD_RESET',
      ]),
    );
  });

  it('returns 404 NOT_FOUND for unknown user ID', async () => {
    const res = await request(app)
      .get('/api/v1/users/00000000-0000-4000-8000-000000000099')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('enforces strict user rules: name, Indian mobile normalization, email lowercase/max, locations, 409 conflicts, and unknown field rejection', async () => {
    const basePerms = {
      viewCost: false,
      editItems: false,
      createTransfers: true,
      exportData: false,
      printLabels: true,
      approveSmallAdjustments: false,
      approvalLimitQty: 5,
    };

    // Unknown field rejected by OpenAPI + validator
    const unknownRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Valid Name',
        email: `unknown-${Date.now()}@smartinventory.local`,
        role: 'STAFF',
        permissions: basePerms,
        locationIds: [mainWarehouseId],
        unexpectedField: 'hacker',
      });
    expect(unknownRes.status).toBe(400);

    // Invalid names (digits, double space, 1 char, >50 chars)
    for (const badName of ['John 123', 'John  Doe', 'A', 'A'.repeat(51)]) {
      const r = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: badName,
          email: `badname-${Date.now()}@smartinventory.local`,
          role: 'STAFF',
          permissions: basePerms,
          locationIds: [mainWarehouseId],
        });
      expect(r.status).toBe(400);
    }

    // Empty locations required check
    const noLocRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Valid User',
        email: `noloc-${Date.now()}@smartinventory.local`,
        role: 'STAFF',
        permissions: basePerms,
        locationIds: [],
      });
    expect(noLocRes.status).toBe(400);
    expect(noLocRes.body.error.details[0]?.field).toBe('locationIds');

    // Bad phones: starting < 6, all-same-digit, wrong length
    for (const badPhone of ['5876543210', '9999999999', '98765']) {
      const r = await request(app)
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Valid User',
          email: `badphone-${Date.now()}@smartinventory.local`,
          phone: badPhone,
          role: 'STAFF',
          permissions: basePerms,
          locationIds: [mainWarehouseId],
        });
      expect(r.status).toBe(400);
    }

    // Valid padded name, mixed-case email, and '+91 98...' phone normalized & stored as 10 digits
    const suffix = String(Date.now()).slice(-7);
    const createOk = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: '  Aarav Sharma  ',
        email: `Aarav.${suffix}@SmartInventory.Local`,
        phone: `+91 7${suffix}12`.slice(0, 14),
        role: 'STAFF',
        permissions: basePerms,
        locationIds: [mainWarehouseId],
      });
    expect(createOk.status).toBe(201);
    createdUserIds.push(createOk.body.data.id as string);
    expect(createOk.body.data.name).toBe('Aarav Sharma');
    expect(createOk.body.data.email).toBe(`aarav.${suffix}@smartinventory.local`);
    expect(createOk.body.data.phone).toMatch(/^[6-9][0-9]{9}$/);

    // Duplicate phone with leading 0 format still collides with 409 DUPLICATE_PHONE
    const dupPhone = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Second User',
        email: `second.${suffix}@smartinventory.local`,
        phone: `0${createOk.body.data.phone as string}`,
        role: 'STAFF',
        permissions: basePerms,
        locationIds: [mainWarehouseId],
      });
    expect(dupPhone.status).toBe(409);
    expect(dupPhone.body.error.code).toBe('DUPLICATE_PHONE');
  });
});
