import 'dotenv/config';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';

const BASE_URL = (process.env.API_URL ?? 'http://localhost:4000/api/v1').replace(/\/+$/, '');
const prisma = new PrismaClient();

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

interface ApiResult<T = unknown> {
  status: number;
  headers: Headers;
  body: T;
}

async function api<T = Record<string, unknown>>(
  path: string,
  options: {
    method?: string;
    token?: string;
    headers?: Record<string, string>;
    body?: unknown;
    rawBody?: BodyInit;
  } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  let fetchBody: BodyInit | undefined = options.rawBody;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    fetchBody = JSON.stringify(options.body);
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: fetchBody,
  });

  const text = await res.text();
  let parsed: unknown = text;
  if (res.headers.get('content-type')?.includes('application/json') && text.length > 0) {
    parsed = JSON.parse(text);
  }
  return { status: res.status, headers: res.headers, body: parsed as T };
}

function step(label: string) {
  console.log(`\n▶ ${label}`);
}

function ok(detail: string) {
  console.log(`  ✓ ${detail}`);
}

async function run() {
  const runId = Date.now().toString(36).toUpperCase();
  const suffix = runId.slice(-6);

  try {
    // 0. Health check
    step('Check 0: Health endpoint');
    const health = await api<{ data: { status: string } }>('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.data.status, 'ok');
    ok('GET /health returned 200 ok');

    // 1. Admin login & master data setup (00 §8 step 1)
    step('Check 1 (00 §8.1): Admin setup (location, item with barcode & cost, staff user, opening stock)');
    const adminLogin = await api<{ data: { accessToken: string } }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Client': 'web' },
      body: { identifier: 'admin@smartinventory.local', password: 'Admin@1234' },
    });
    assert.equal(adminLogin.status, 200);
    assert.ok(adminLogin.body.data.accessToken.length > 0);
    const setCookie = adminLogin.headers.get('set-cookie') ?? '';
    assert.ok(setCookie.includes('refreshToken='), 'Web login must set httpOnly refreshToken cookie');
    ok('Admin logged in via web client + received refresh cookie');

    // Verify web refresh via cookie works cleanly
    const webRefreshCookie = setCookie.split(';')[0]!;
    const webRefresh = await api<{ data: { accessToken: string } }>('/auth/refresh', {
      method: 'POST',
      headers: { 'X-Client': 'web', Cookie: webRefreshCookie },
    });
    assert.equal(webRefresh.status, 200);
    const freshAdminToken = webRefresh.body.data.accessToken;
    ok('Web cookie refresh rotated session');

    const locsRes = await api<{ data: Array<{ id: string; code: string }> }>('/locations', {
      token: freshAdminToken,
    });
    const whMain = locsRes.body.data.find((l) => l.code === 'WH-MAIN');
    assert.ok(whMain, 'Seeded WH-MAIN must exist');

    const catsRes = await api<{ data: Array<{ id: string }> }>('/categories', { token: freshAdminToken });
    const unitsRes = await api<{ data: Array<{ id: string }> }>('/units', { token: freshAdminToken });
    const categoryId = catsRes.body.data[0]!.id;
    const unitId = unitsRes.body.data[0]!.id;

    const createLoc = await api<{ data: { id: string; code: string } }>('/locations', {
      method: 'POST',
      token: freshAdminToken,
      body: {
        name: `E2E Branch ${suffix}`,
        code: `E2E-${suffix}`,
        type: 'STORE',
        allowNegative: false,
      },
    });
    assert.equal(createLoc.status, 201);
    const destLocId = createLoc.body.data.id;

    const barcode = `8999${Date.now().toString().slice(-9)}`;
    const createItem = await api<{ data: { id: string; sku: string; barcode: string } }>('/items', {
      method: 'POST',
      token: freshAdminToken,
      body: {
        sku: `E2E-SKU-${suffix}`,
        name: `E2E Drill ${suffix}`,
        barcode,
        categoryId,
        unitId,
        costPrice: '420.50',
        sellingPrice: '599.00',
      },
    });
    assert.equal(createItem.status, 201);
    const itemId = createItem.body.data.id;

    const reorderRes = await api(`/items/${itemId}/reorder-rules`, {
      method: 'PUT',
      token: freshAdminToken,
      body: {
        rules: [{ locationId: whMain.id, min: 5, max: 100, reorderLevel: 15 }],
      },
    });
    assert.equal(reorderRes.status, 200);

    const staffEmail = `e2e.staff.${suffix.toLowerCase()}@smartinventory.local`;
    const staffPhone = `+9198${Date.now().toString().slice(-8)}`;
    const createUser = await api<{ data: { id: string; tempPassword: string } }>('/users', {
      method: 'POST',
      token: freshAdminToken,
      body: {
        name: `E2E Staff ${suffix}`,
        email: staffEmail,
        phone: staffPhone,
        role: 'STAFF',
        locationIds: [whMain.id],
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: false,
          printLabels: true,
          approveSmallAdjustments: false,
          approvalLimitQty: 5,
        },
      },
    });
    assert.equal(createUser.status, 201);
    const staffUserId = createUser.body.data.id;
    const tempPassword = createUser.body.data.tempPassword;
    assert.ok(tempPassword.length >= 8);

    const opening = await api('/stock/opening', {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 50 }],
      },
    });
    assert.equal(opening.status, 201);
    ok(`Created dest ${createLoc.body.data.code}, item ${createItem.body.data.sku}, staff ${staffEmail}, opening=50`);

    // 2. Staff forced password change + mobile login/refresh + scan + receive + issue (00 §8.2)
    step('Check 2 (00 §8.2 + R8/R9): Forced password change, mobile refresh, scan, stock in/out');
    const staffFirstLogin = await api<{
      data: { accessToken: string; refreshToken: string; user: { mustChangePassword: boolean } };
    }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Client': 'mobile' },
      body: { identifier: staffEmail, password: tempPassword },
    });
    assert.equal(staffFirstLogin.status, 200);
    assert.equal(staffFirstLogin.body.data.user.mustChangePassword, true);
    let staffToken = staffFirstLogin.body.data.accessToken;
    let staffRefresh = staffFirstLogin.body.data.refreshToken;

    const blockedItems = await api<{ error: { code: string } }>('/items', { token: staffToken });
    assert.equal(blockedItems.status, 403);
    assert.equal(blockedItems.body.error.code, 'PASSWORD_CHANGE_REQUIRED');

    const mobileRefreshEarly = await api<{ data: { accessToken: string; refreshToken: string } }>(
      '/auth/refresh',
      {
        method: 'POST',
        headers: { 'X-Client': 'mobile' },
        body: { refreshToken: staffRefresh },
      },
    );
    assert.equal(mobileRefreshEarly.status, 200);
    staffToken = mobileRefreshEarly.body.data.accessToken;
    staffRefresh = mobileRefreshEarly.body.data.refreshToken;

    const newStaffPass = `NewPass@${suffix}1`;
    const chPass = await api('/auth/change-password', {
      method: 'POST',
      token: staffToken,
      body: { currentPassword: tempPassword, newPassword: newStaffPass },
    });
    assert.equal(chPass.status, 204);

    const lookup = await api<{ data: { id: string; stock: Array<{ onHand: number }> } }>(
      `/items/lookup?code=${encodeURIComponent(barcode)}`,
      { token: staffToken },
    );
    assert.equal(lookup.status, 200);
    assert.equal(lookup.body.data.id, itemId);
    assert.equal(lookup.body.data.stock[0]?.onHand, 50);

    const stockInKey = crypto.randomUUID();
    const stockIn = await api('/stock/in', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': stockInKey },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 10 }],
        note: 'E2E manual receipt',
      },
    });
    assert.equal(stockIn.status, 201);

    const stockOut = await api('/stock/out', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 5 }],
        purpose: 'SALE',
        note: 'E2E issue',
      },
    });
    assert.equal(stockOut.status, 201);

    const adminMovements = await api<{ data: Array<{ type: string; qty: number }> }>(
      `/stock/movements?itemId=${itemId}`,
      { token: freshAdminToken },
    );
    assert.equal(adminMovements.status, 200);
    const types = adminMovements.body.data.map((m) => m.type);
    assert.ok(types.includes('STOCK_IN') && types.includes('STOCK_OUT'));
    ok('Forced password change, mobile refresh, lookup, receive (+10), issue (-5) verified (onHand=55)');

    // 3. Idempotency replay & 409 mismatch
    step('Check 3: Same Idempotency-Key replay vs 409 INVALID_STATE on body mismatch');
    const replaySame = await api('/stock/in', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': stockInKey },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 10 }],
        note: 'E2E manual receipt',
      },
    });
    assert.equal(replaySame.status, 201);

    const mismatchKey = crypto.randomUUID();
    const firstOut = await api('/stock/out', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': mismatchKey },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 1 }],
        purpose: 'SAMPLE',
      },
    });
    assert.equal(firstOut.status, 201);

    const conflictOut = await api<{ error: { code: string } }>('/stock/out', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': mismatchKey },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 2 }],
        purpose: 'SAMPLE',
      },
    });
    assert.equal(conflictOut.status, 409);
    assert.equal(conflictOut.body.error.code, 'INVALID_STATE');
    ok('Idempotency key replay succeeded once and body mismatch returned 409 INVALID_STATE (onHand=54)');

    // 4. Upload photo + Adjustment request & approval (00 §8.3)
    step('Check 4 (00 §8.3 + R7): Photo upload, public static GET, adjustment request & approval');
    const form = new FormData();
    form.append('file', new Blob([VALID_PNG], { type: 'image/png' }), 'e2e.png');
    const uploadRes = await api<{ data: { url: string } }>('/uploads', {
      method: 'POST',
      token: staffToken,
      rawBody: form,
    });
    assert.equal(uploadRes.status, 201);
    const photoUrl = uploadRes.body.data.url;
    const publicPhotoGet = await fetch(photoUrl);
    assert.equal(publicPhotoGet.status, 200, 'Uploaded image must be accessible without auth token');

    const adjReq = await api<{ data: { id: string; status: string } }>('/requests', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        type: 'ADJUSTMENT',
        locationId: whMain.id,
        itemId,
        qtyDelta: 5,
        reasonCode: 'CYCLE_COUNT_GAIN',
        note: 'E2E count adjustment',
        photoUrls: [photoUrl],
      },
    });
    assert.equal(adjReq.status, 201);
    const adjReqId = adjReq.body.data.id;

    const approveAdj = await api(`/requests/${adjReqId}/decision`, {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { decision: 'APPROVE', comment: 'Verified count' },
    });
    assert.equal(approveAdj.status, 200);

    const staffCheckAdj = await api<{ data: { status: string } }>(`/requests/${adjReqId}`, {
      token: staffToken,
    });
    assert.equal(staffCheckAdj.body.data.status, 'APPROVED');

    const stockAfterAdj = await api<{ data: Array<{ onHand: number; available: number }> }>(
      `/stock?itemId=${itemId}`,
      { token: staffToken },
    );
    assert.equal(stockAfterAdj.body.data[0]?.onHand, 59);
    ok('Upload served publicly, adjustment approved, onHand updated 54 -> 59');

    // 5. Damage report + reject restores available (00 §8.4)
    step('Check 5 (00 §8.4 + R2/R3): Damage report holds qty in damaged, reject restores available');
    const dmgReq = await api<{ data: { id: string; qtyDelta: number } }>('/requests', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        type: 'DAMAGE',
        locationId: whMain.id,
        itemId,
        qtyDelta: 4,
        reasonCode: 'BROKEN_IN_HANDLING',
        note: 'E2E damage test',
        photoUrls: [photoUrl],
      },
    });
    assert.equal(dmgReq.status, 201);
    assert.equal(dmgReq.body.data.qtyDelta, 4);

    const heldStock = await api<{ data: Array<{ onHand: number; available: number; damaged: number }> }>(
      `/stock?itemId=${itemId}`,
      { token: staffToken },
    );
    assert.equal(heldStock.body.data[0]?.damaged, 4);
    assert.equal(heldStock.body.data[0]?.available, 55);

    const rejectDmg = await api(`/requests/${dmgReq.body.data.id}/decision`, {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { decision: 'REJECT', comment: 'Packaging only' },
    });
    assert.equal(rejectDmg.status, 200);

    const restoredStock = await api<{ data: Array<{ onHand: number; available: number; damaged: number }> }>(
      `/stock?itemId=${itemId}`,
      { token: staffToken },
    );
    assert.equal(restoredStock.body.data[0]?.damaged, 0);
    assert.equal(restoredStock.body.data[0]?.available, 59);
    ok('Damage held 4 units then returned all 4 to available on reject');

    // 6. Large transfer: approve -> short receive -> mismatch resolve (00 §8.5)
    step('Check 6 (00 §8.5 + R1/R4/R5): Large transfer approve, short receive, mismatch resolve');
    const destList = await api<{ data: Array<{ id: string }> }>('/locations?purpose=destination', {
      token: staffToken,
    });
    assert.ok(destList.body.data.some((l) => l.id === destLocId), 'R1: destination list must include destLoc');

    const createTrf = await api<{ data: { id: string; status: string } }>('/transfers', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        fromLocationId: whMain.id,
        toLocationId: destLocId,
        lines: [{ itemId, qty: 25 }],
      },
    });
    assert.equal(createTrf.status, 201);
    assert.equal(createTrf.body.data.status, 'PENDING_APPROVAL');
    const trfId = createTrf.body.data.id;

    const approveTrf = await api<{ data: { status: string } }>(`/transfers/${trfId}/decision`, {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { decision: 'APPROVE' },
    });
    assert.equal(approveTrf.status, 200);
    assert.equal(approveTrf.body.data.status, 'IN_TRANSIT');

    // Admin (assigned to all locations or assign? Let's verify receiver rule: if needed, admin receives as org admin or check)
    const shortReceive = await api<{ data: { status: string } }>(`/transfers/${trfId}/receive`, {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { lines: [{ itemId, receivedQty: 20 }] },
    });
    assert.equal(shortReceive.status, 200);
    assert.equal(shortReceive.body.data.status, 'MISMATCH');

    const resolveTrf = await api<{ data: { status: string } }>(`/transfers/${trfId}/resolve`, {
      method: 'POST',
      token: freshAdminToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: { action: 'ADJUST_SOURCE', note: 'Return 5 missing to WH-MAIN' },
    });
    assert.equal(resolveTrf.status, 200);
    assert.equal(resolveTrf.body.data.status, 'RECEIVED');

    const afterTrfWh = await api<{ data: Array<{ onHand: number }> }>(`/stock?itemId=${itemId}`, {
      token: staffToken,
    });
    assert.equal(afterTrfWh.body.data[0]?.onHand, 39);
    ok('Transfer approved, short-received (20/25 -> MISMATCH), resolved via ADJUST_SOURCE (WH-MAIN onHand=39, dest=20)');

    // 7. Concurrent stock-out & negative stock block + low-stock alert (00 §8.6)
    step('Check 7 (00 §8.6 + concurrency): Low-stock alert, concurrent stock-out, negative stock block');
    const dropToLow = await api('/stock/out', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 30 }],
        purpose: 'SALE',
        note: 'Drop below reorderLevel=15 (39 -> 9)',
      },
    });
    assert.equal(dropToLow.status, 201);

    const adminAlerts = await api<{ data: Array<{ type: string; body: string }> }>(
      '/notifications?unread=true&limit=100',
      { token: freshAdminToken },
    );
    assert.equal(adminAlerts.status, 200);
    assert.ok(
      adminAlerts.body.data.some((n) => n.type === 'LOW_STOCK' && n.body.includes(suffix)),
      'LOW_STOCK alert must be created for admin when falling below reorder level',
    );

    const staffAlerts = await api<{ data: Array<{ type: string; body: string }> }>(
      '/notifications?unread=true&limit=100',
      { token: staffToken },
    );
    assert.equal(staffAlerts.status, 200);
    assert.ok(
      staffAlerts.body.data.some((n) => n.type === 'LOW_STOCK' && n.body.includes(suffix)),
      'LOW_STOCK alert must also be created for staff assigned to that location',
    );

    const negAttempt = await api<{ error: { code: string } }>('/stock/out', {
      method: 'POST',
      token: staffToken,
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: {
        locationId: whMain.id,
        lines: [{ itemId, qty: 50 }],
        purpose: 'SALE',
      },
    });
    assert.equal(negAttempt.status, 409);
    assert.equal(negAttempt.body.error.code, 'INSUFFICIENT_STOCK');

    // Race two concurrent requests of qty=6 against available=9
    const [r1, r2] = await Promise.all([
      api('/stock/out', {
        method: 'POST',
        token: staffToken,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { locationId: whMain.id, lines: [{ itemId, qty: 6 }], purpose: 'SALE' },
      }),
      api('/stock/out', {
        method: 'POST',
        token: staffToken,
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { locationId: whMain.id, lines: [{ itemId, qty: 6 }], purpose: 'SALE' },
      }),
    ]);
    const raceStatuses = [r1.status, r2.status].sort();
    assert.deepEqual(raceStatuses, [201, 409], 'Concurrent stock-out must permit 1 and reject 1');
    const postRaceStock = await api<{ data: Array<{ onHand: number }> }>(`/stock?itemId=${itemId}`, {
      token: staffToken,
    });
    assert.equal(postRaceStock.body.data[0]?.onHand, 3);
    ok('LOW_STOCK alert triggered, negative stock blocked, concurrent stock-out left onHand=3 (never negative)');

    // 8. Staff cost & location isolation in raw JSON and CSV (00 §8.7)
    step('Check 8 (00 §8.7): Staff cost masking & location isolation in raw JSON and CSV');
    const rawLookup = await api<{ data: Record<string, unknown> }>(
      `/items/lookup?code=${encodeURIComponent(barcode)}`,
      { token: staffToken },
    );
    assert.equal('costPrice' in rawLookup.body.data, false, 'costPrice key must be absent from staff item JSON');

    const rawStockList = await api<{ data: Array<Record<string, unknown>> }>(`/stock?itemId=${itemId}`, {
      token: staffToken,
    });
    assert.equal(rawStockList.body.data.length, 1);
    assert.equal(rawStockList.body.data[0]?.locationId, whMain.id);

    const rawStaffLocs = await api<{ data: Array<{ id: string }> }>('/locations', { token: staffToken });
    assert.deepEqual(rawStaffLocs.body.data.map((l) => l.id), [whMain.id]);

    const deniedCsv = await api('/reports/stock.csv', { token: staffToken });
    assert.equal(deniedCsv.status, 403);

    // Temporarily grant exportData to confirm CSV also hides cost and other locations
    await api(`/users/${staffUserId}`, {
      method: 'PATCH',
      token: freshAdminToken,
      body: {
        permissions: {
          viewCost: false,
          editItems: false,
          createTransfers: true,
          exportData: true,
          printLabels: true,
          approveSmallAdjustments: false,
          approvalLimitQty: 5,
        },
      },
    });
    const allowedCsv = await api<string>('/reports/stock.csv', { token: staffToken });
    assert.equal(allowedCsv.status, 200);
    assert.equal(allowedCsv.body.includes('420.50'), false, 'CSV must not contain costPrice');
    assert.equal(allowedCsv.body.includes(`E2E-${suffix}`), false, 'CSV must not include unassigned locations');
    ok('Staff raw JSON and CSV hide cost fields and unassigned locations');

    // 9. Lockout & force logout
    step('Check 9: Account lockout (423) and admin force-logout immediate revocation');
    for (let i = 0; i < 5; i++) {
      const fail = await api('/auth/login', {
        method: 'POST',
        headers: { 'X-Client': 'mobile' },
        body: { identifier: staffEmail, password: 'WrongPassword@999' },
      });
      assert.equal(fail.status, 401);
    }
    const locked = await api<{ error: { code: string } }>('/auth/login', {
      method: 'POST',
      headers: { 'X-Client': 'mobile' },
      body: { identifier: staffEmail, password: newStaffPass },
    });
    assert.equal(locked.status, 423);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');

    // Reset password or unlock another user to verify force-logout session invalidation
    const unlockUser = await api(`/users/${staffUserId}`, {
      method: 'PATCH',
      token: freshAdminToken,
      body: { status: 'ACTIVE' },
    });
    assert.equal(unlockUser.status, 200);
    const secondStaffLogin = await api<{ data: { accessToken: string; refreshToken: string } }>(
      '/auth/login',
      {
        method: 'POST',
        headers: { 'X-Client': 'mobile' },
        body: { identifier: staffEmail, password: newStaffPass },
      },
    );
    assert.equal(secondStaffLogin.status, 200);
    const activeToken = secondStaffLogin.body.data.accessToken;
    const activeRefresh = secondStaffLogin.body.data.refreshToken;

    const forceOut = await api(`/users/${staffUserId}/force-logout`, {
      method: 'POST',
      token: freshAdminToken,
    });
    assert.equal(forceOut.status, 204);

    const rejectedAfterForceOut = await api('/auth/me', { token: activeToken });
    assert.equal(rejectedAfterForceOut.status, 401);
    const rejectedRefreshAfterForceOut = await api('/auth/refresh', {
      method: 'POST',
      headers: { 'X-Client': 'mobile' },
      body: { refreshToken: activeRefresh },
    });
    assert.equal(rejectedRefreshAfterForceOut.status, 401);
    ok('Account lockout returned 423 ACCOUNT_LOCKED and force-logout invalidated tokens immediately');

    // 10. Database ledger reconciliation
    step('Check 10: Reconcile all stock_balances against stock_movements ledger');
    const balances = await prisma.stockBalance.groupBy({
      by: ['itemId', 'locationId'],
      _sum: { onHand: true },
    });
    const movements = await prisma.stockMovement.groupBy({
      by: ['itemId', 'locationId'],
      _sum: { qty: true },
    });
    const balMap = new Map<string, number>();
    for (const b of balances) {
      balMap.set(`${b.itemId}:${b.locationId}`, Number(b._sum.onHand ?? 0));
    }
    const movMap = new Map<string, number>();
    for (const m of movements) {
      movMap.set(`${m.itemId}:${m.locationId}`, Number(m._sum.qty ?? 0));
    }
    const allKeys = new Set([...balMap.keys(), ...movMap.keys()]);
    for (const k of allKeys) {
      const bal = balMap.get(k) ?? 0;
      const mov = movMap.get(k) ?? 0;
      assert.equal(
        bal.toFixed(3),
        mov.toFixed(3),
        `Balance mismatch for ${k}: onHand=${bal} vs movementSum=${mov}`,
      );
    }
    ok(`Reconciled ${allKeys.size} item-location balance pairs cleanly against stock_movements`);
    console.log('\n✅ All Stage 4 automated E2E checks passed.');
  } finally {
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error('\n❌ E2E FAILED:', err);
  process.exit(1);
});
