import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app, createApp } from '../../app.js';
import { prisma } from '../../lib/db.js';
import { hashToken } from '../../middleware/auth.js';
import { generateTotp } from './totp.js';

describe('Auth module (/api/v1/auth)', () => {
  const createdUserIds: string[] = [];
  let testEmail = '';
  let testPhone = '';
  const initialPassword = 'UserPass@1234';

  beforeAll(async () => {
    const suffix = Date.now();
    testEmail = `auth-test-${suffix}@smartinventory.local`;
    testPhone = `99${String(suffix).slice(-8)}`;
    const passwordHash = await argon2.hash(initialPassword);
    const mainWarehouse = await prisma.location.findUniqueOrThrow({ where: { code: 'WH-MAIN' } });

    const user = await prisma.user.create({
      data: {
        name: 'Auth Test User',
        email: testEmail,
        phone: testPhone,
        passwordHash,
        role: 'STAFF',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: false,
          approvalLimitQty: 5,
        },
        userLocations: {
          create: { locationId: mainWarehouse.id },
        },
      },
    });
    createdUserIds.push(user.id);
  });

  afterAll(async () => {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('logs in via web client with email, sets httpOnly cookie, omits refreshToken in body, and fetches /me', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'web')
      .send({ identifier: testEmail, password: initialPassword });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeTypeOf('string');
    expect(res.body.data.refreshToken).toBeUndefined();
    expect(res.body.data.user.email).toBe(testEmail);
    expect(res.headers['set-cookie']).toBeDefined();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
    expect(refreshCookie).toContain('HttpOnly');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${res.body.data.accessToken as string}`);

    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(testEmail);
  });

  it('logs in via mobile client with phone, stores only hashed refresh token, rotates on refresh, and revokes on logout', async () => {
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'mobile')
      .send({ identifier: testPhone, password: initialPassword });

    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.data.accessToken as string;
    expect(accessToken).toBeTypeOf('string');
    const rawRefreshToken = loginRes.body.data.refreshToken as string;
    expect(rawRefreshToken).toMatch(/^rt_/);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawRefreshToken) },
    });
    expect(stored).not.toBeNull();
    expect(stored?.tokenHash).not.toBe(rawRefreshToken);

    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: rawRefreshToken });

    expect(refreshRes.status).toBe(200);
    const newAccessToken = refreshRes.body.data.accessToken as string;
    const newRefreshToken = refreshRes.body.data.refreshToken as string;
    expect(newAccessToken).toBeTypeOf('string');
    expect(newRefreshToken).toMatch(/^rt_/);
    expect(newRefreshToken).not.toBe(rawRefreshToken);

    // Replaying an already-rotated token triggers reuse detection and revokes the newer token
    const replayRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: rawRefreshToken });
    expect(replayRes.status).toBe(401);

    const postReuseRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: newRefreshToken });
    expect(postReuseRefresh.status).toBe(401);

    // Log in again and verify logout revokes active refresh token
    const loginAgainRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'mobile')
      .send({ identifier: testPhone, password: initialPassword });
    expect(loginAgainRes.status).toBe(200);
    const secondAccess = loginAgainRes.body.data.accessToken as string;
    const secondRefresh = loginAgainRes.body.data.refreshToken as string;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('X-Client', 'mobile')
      .set('Authorization', `Bearer ${secondAccess}`)
      .send({ refreshToken: secondRefresh });
    expect(logoutRes.status).toBe(204);

    // Refresh with revoked token fails
    const postLogoutRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: secondRefresh });
    expect(postLogoutRefresh.status).toBe(401);
    expect(postLogoutRefresh.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refreshes and logs out via httpOnly cookie with empty body on web client (R9)', async () => {
    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('X-Client', 'web')
      .send({ identifier: testEmail, password: initialPassword });
    expect(loginRes.status).toBe(200);
    const accessToken = loginRes.body.data.accessToken as string;

    const refreshRes = await agent
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'web')
      .send({});
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.accessToken).toBeTypeOf('string');
    expect(refreshRes.body.data.refreshToken).toBeUndefined();

    // Web logout sends no body (cookie-based)
    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('X-Client', 'web')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(logoutRes.status).toBe(204);

    // Subsequent cookie refresh fails because cookie was cleared & token revoked
    const postLogoutRefresh = await agent
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'web');
    expect(postLogoutRefresh.status).toBe(401);
  });

  it('enforces mustChangePassword on protected endpoints until password is changed', async () => {
    const suffix = Date.now() + 1;
    const tempEmail = `must-change-${suffix}@smartinventory.local`;
    const tempPass = 'Temp@1234';
    const nextPass = 'StrongPass@2026';

    const user = await prisma.user.create({
      data: {
        name: 'Must Change User',
        email: tempEmail,
        passwordHash: await argon2.hash(tempPass),
        role: 'ADMIN',
        status: 'ACTIVE',
        mustChangePassword: true,
        permissions: {
          viewCost: true,
          editItems: true,
          createTransfers: true,
          exportData: true,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 100,
        },
      },
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'mobile')
      .send({ identifier: tempEmail, password: tempPass });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.data.accessToken as string;
    const refresh1 = loginRes.body.data.refreshToken as string;

    // /auth/me is allowed
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.mustChangePassword).toBe(true);

    // R8: /auth/refresh and /auth/logout are also allowed while mustChangePassword=true
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('X-Client', 'mobile')
      .send({ refreshToken: refresh1 });
    expect(refreshRes.status).toBe(200);
    const refreshedAccess = refreshRes.body.data.accessToken as string;
    const refreshedToken = refreshRes.body.data.refreshToken as string;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('X-Client', 'mobile')
      .set('Authorization', `Bearer ${refreshedAccess}`)
      .send({ refreshToken: refreshedToken });
    expect(logoutRes.status).toBe(204);

    // Log back in for remaining checks
    const relogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: tempEmail, password: tempPass });
    const activeToken = relogin.body.data.accessToken as string;

    // Other endpoints are blocked with 403 PASSWORD_CHANGE_REQUIRED
    const usersRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(usersRes.status).toBe(403);
    expect(usersRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Wrong currentPassword returns 400 VALIDATION_ERROR
    const badChangeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${activeToken}`)
      .send({ currentPassword: 'WrongPassword', newPassword: nextPass });
    expect(badChangeRes.status).toBe(400);
    expect(badChangeRes.body.error.code).toBe('VALIDATION_ERROR');

    // Valid change-password clears mustChangePassword
    const changeRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${activeToken}`)
      .send({ currentPassword: tempPass, newPassword: nextPass });
    expect(changeRes.status).toBe(204);

    // Now /users succeeds
    const afterUsersRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${activeToken}`);
    expect(afterUsersRes.status).toBe(200);
  });

  it('locks account after 5 failed logins and returns 423 ACCOUNT_LOCKED', async () => {
    const suffix = Date.now() + 2;
    const lockEmail = `lock-test-${suffix}@smartinventory.local`;
    const pass = 'Correct@1234';

    const user = await prisma.user.create({
      data: {
        name: 'Lock Test User',
        email: lockEmail,
        passwordHash: await argon2.hash(pass),
        role: 'STAFF',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: false,
          exportData: false,
          printLabels: false,
          approveSmallAdjustments: false,
          approvalLimitQty: 0,
        },
      },
    });
    createdUserIds.push(user.id);

    for (let i = 0; i < 5; i++) {
      const failRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: lockEmail, password: 'WrongPassword' });
      expect(failRes.status).toBe(401);
      expect(failRes.body.error.code).toBe('INVALID_CREDENTIALS');
    }

    const lockedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: lockEmail, password: pass });
    expect(lockedRes.status).toBe(423);
    expect(lockedRes.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('rate-limits auth endpoints with 429 RATE_LIMITED', async () => {
    const limitedApp = createApp({ authRateLimitMax: 2, authRateLimitWindowMs: 60_000 });

    const r1 = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody@smartinventory.local', password: 'WrongPassword' });
    expect(r1.status).toBe(401);

    const r2 = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody@smartinventory.local', password: 'WrongPassword' });
    expect(r2.status).toBe(401);

    const r3 = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ identifier: 'nobody@smartinventory.local', password: 'WrongPassword' });
    expect(r3.status).toBe(429);
    expect(r3.body.error.code).toBe('RATE_LIMITED');

    const ref1 = await request(limitedApp).post('/api/v1/auth/refresh').send({});
    expect(ref1.status).toBe(401);
    const ref2 = await request(limitedApp).post('/api/v1/auth/refresh').send({});
    expect(ref2.status).toBe(401);
    const ref3 = await request(limitedApp).post('/api/v1/auth/refresh').send({});
    expect(ref3.status).toBe(429);
    expect(ref3.body.error.code).toBe('RATE_LIMITED');
  });

  it('sets up, enables, challenges, accepts single-use backup codes, and disables 2FA', async () => {
    const tfaEmail = `auth-2fa-${Date.now()}@smartinventory.local`;
    const pass = 'AdminTwoFactor@123';
    const passwordHash = await argon2.hash(pass);

    const adminUser = await prisma.user.create({
      data: {
        name: 'TwoFactor Admin',
        email: tfaEmail,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        mustChangePassword: false,
        permissions: {
          viewCost: true,
          editItems: true,
          createTransfers: true,
          exportData: true,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 999,
        },
      },
    });
    createdUserIds.push(adminUser.id);

    const initialLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'web')
      .send({ identifier: tfaEmail, password: pass });
    expect(initialLogin.status).toBe(200);
    expect(initialLogin.body.data.requiresTwoFactor).toBe(false);
    const accessToken = initialLogin.body.data.accessToken as string;

    const setupRes = await request(app)
      .post('/api/v1/auth/2fa/setup')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(setupRes.status).toBe(200);
    const secret = setupRes.body.data.secret as string;
    expect(secret.length).toBeGreaterThanOrEqual(16);
    expect(setupRes.body.data.otpauthUri).toContain(`secret=${secret}`);

    const badEnable = await request(app)
      .post('/api/v1/auth/2fa/enable')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: '000000' });
    // Even in rare collision, wrong code is rejected in practice; verify exact different code
    if (generateTotp(secret) === '000000') {
      expect(badEnable.status).toBe(200);
    } else {
      expect(badEnable.status).toBe(400);
    }

    const validOtp = generateTotp(secret);
    const enableRes = await request(app)
      .post('/api/v1/auth/2fa/enable')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ code: validOtp });
    expect(enableRes.status).toBe(200);
    expect(enableRes.body.data.enabled).toBe(true);
    const backupCodes = enableRes.body.data.backupCodes as string[];
    expect(backupCodes).toHaveLength(8);

    // Step 1 login now returns a 2FA challenge instead of issuing tokens
    const challengeLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'web')
      .send({ identifier: tfaEmail, password: pass });
    expect(challengeLogin.status).toBe(200);
    expect(challengeLogin.body.data.requiresTwoFactor).toBe(true);
    expect(challengeLogin.body.data.accessToken).toBeUndefined();
    const challengeToken = challengeLogin.body.data.challengeToken as string;
    expect(challengeToken).toBeTypeOf('string');

    // Challenge token cannot be used directly on authenticated endpoints
    const misuseRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${challengeToken}`);
    expect(misuseRes.status).toBe(401);

    // Invalid code fails
    const badCode = validOtp === '111111' ? '222222' : '111111';
    const wrongOtpLogin = await request(app)
      .post('/api/v1/auth/login/2fa')
      .set('X-Client', 'web')
      .send({ challengeToken, code: badCode });
    expect(wrongOtpLogin.status).toBe(401);

    // Single-use backup code completes login
    const backupLogin = await request(app)
      .post('/api/v1/auth/login/2fa')
      .set('X-Client', 'mobile')
      .send({ challengeToken, code: backupCodes[0] });
    expect(backupLogin.status).toBe(200);
    expect(backupLogin.body.data.accessToken).toBeTypeOf('string');
    expect(backupLogin.body.data.refreshToken).toMatch(/^rt_/);
    expect(backupLogin.body.data.user.twoFactorEnabled).toBe(true);

    // Same backup code cannot be reused
    const reuseBackup = await request(app)
      .post('/api/v1/auth/login/2fa')
      .set('X-Client', 'mobile')
      .send({ challengeToken, code: backupCodes[0] });
    expect(reuseBackup.status).toBe(401);

    // TOTP completes login
    const totpLogin = await request(app)
      .post('/api/v1/auth/login/2fa')
      .set('X-Client', 'web')
      .send({ challengeToken, code: generateTotp(secret) });
    expect(totpLogin.status).toBe(200);
    const verifiedToken = totpLogin.body.data.accessToken as string;

    // Disable 2FA
    const disableRes = await request(app)
      .post('/api/v1/auth/2fa/disable')
      .set('Authorization', `Bearer ${verifiedToken}`)
      .send({ password: pass, code: generateTotp(secret) });
    expect(disableRes.status).toBe(204);

    // Login succeeds directly again
    const postDisableLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'web')
      .send({ identifier: tfaEmail, password: pass });
    expect(postDisableLogin.status).toBe(200);
    expect(postDisableLogin.body.data.requiresTwoFactor).toBe(false);
    expect(postDisableLogin.body.data.user.twoFactorEnabled).toBe(false);
  });

  it('persists user theme preference via PATCH /auth/me/preferences and rejects invalid themes', async () => {
    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client', 'mobile')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    expect(staffLogin.status).toBe(200);
    expect(staffLogin.body.data.user.theme).toBe('CLASSIC');
    const token = staffLogin.body.data.accessToken as string;

    const unauth = await request(app)
      .patch('/api/v1/auth/me/preferences')
      .send({ theme: 'OCEAN' });
    expect(unauth.status).toBe(401);

    const invalid = await request(app)
      .patch('/api/v1/auth/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ theme: 'NEON' });
    expect(invalid.status).toBe(400);

    const patchRes = await request(app)
      .patch('/api/v1/auth/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ theme: 'TEAL' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.theme).toBe('TEAL');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.theme).toBe('TEAL');

    // Reset back to CLASSIC so subsequent seed-state assumptions remain clean
    const resetRes = await request(app)
      .patch('/api/v1/auth/me/preferences')
      .set('Authorization', `Bearer ${token}`)
      .send({ theme: 'CLASSIC' });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.theme).toBe('CLASSIC');
  });
});
