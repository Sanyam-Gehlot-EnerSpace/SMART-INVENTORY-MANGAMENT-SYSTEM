import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { prisma } from '../../lib/db.js';

describe('Master data module (/locations, /categories, /brands, /units)', () => {
  let adminToken = '';
  let staffToken = '';
  let mainWarehouseId = '';
  let storeAId = '';

  const createdLocationIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdBrandIds: string[] = [];
  const createdUnitIds: string[] = [];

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
    const store = await prisma.location.findUniqueOrThrow({ where: { code: 'ST-A' } });
    mainWarehouseId = wh.id;
    storeAId = store.id;
  });

  afterAll(async () => {
    if (createdLocationIds.length > 0) {
      await prisma.location.deleteMany({ where: { id: { in: createdLocationIds } } });
    }
    if (createdCategoryIds.length > 0) {
      await prisma.category.deleteMany({ where: { id: { in: createdCategoryIds } } });
    }
    if (createdBrandIds.length > 0) {
      await prisma.brand.deleteMany({ where: { id: { in: createdBrandIds } } });
    }
    if (createdUnitIds.length > 0) {
      await prisma.unit.deleteMany({ where: { id: { in: createdUnitIds } } });
    }
    await prisma.$disconnect();
  });

  it('scopes GET /locations to assigned locations for staff and returns all for admin', async () => {
    const adminRes = await request(app)
      .get('/api/v1/locations')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    const adminIds = (adminRes.body.data as Array<{ id: string }>).map((l) => l.id);
    expect(adminIds).toContain(mainWarehouseId);
    expect(adminIds).toContain(storeAId);

    const staffRes = await request(app)
      .get('/api/v1/locations')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffRes.status).toBe(200);
    const staffIds = (staffRes.body.data as Array<{ id: string }>).map((l) => l.id);
    expect(staffIds).toEqual([mainWarehouseId]);

    // R1: ?purpose=destination returns all active locations to staff (excluding inactive)
    const inactiveLoc = await prisma.location.create({
      data: {
        name: `Inactive-${Date.now()}`,
        code: `INACT-${Date.now()}`,
        type: 'STORE',
        active: false,
      },
    });
    createdLocationIds.push(inactiveLoc.id);

    const destRes = await request(app)
      .get('/api/v1/locations?purpose=destination')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(destRes.status).toBe(200);
    const destIds = (destRes.body.data as Array<{ id: string }>).map((l) => l.id);
    expect(destIds).toContain(mainWarehouseId);
    expect(destIds).toContain(storeAId);
    expect(destIds).not.toContain(inactiveLoc.id);

    const badPurpose = await request(app)
      .get('/api/v1/locations?purpose=invalid')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(badPurpose.status).toBe(400);
    expect(badPurpose.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('creates and updates locations and bins as admin, enforcing RBAC and location scope', async () => {
    const suffix = Date.now();
    const staffCreateLoc = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: 'Nope', code: `NO-${suffix}`, type: 'STORE' });
    expect(staffCreateLoc.status).toBe(403);

    const createLoc = await request(app)
      .post('/api/v1/locations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Test Store ${suffix}`,
        code: `TS-${suffix}`,
        type: 'STORE',
        allowNegative: true,
      });
    expect(createLoc.status).toBe(201);
    const locId = createLoc.body.data.id as string;
    createdLocationIds.push(locId);
    expect(createLoc.body.data.allowNegative).toBe(true);

    const patchLoc = await request(app)
      .patch(`/api/v1/locations/${locId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false });
    expect(patchLoc.status).toBe(200);
    expect(patchLoc.body.data.active).toBe(false);

    // Bins: staff can list WH-MAIN bins, forbidden on ST-A
    const staffBinsOk = await request(app)
      .get(`/api/v1/locations/${mainWarehouseId}/bins`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffBinsOk.status).toBe(200);

    const staffBinsForbidden = await request(app)
      .get(`/api/v1/locations/${storeAId}/bins`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(staffBinsForbidden.status).toBe(403);
    expect(staffBinsForbidden.body.error.code).toBe('LOCATION_FORBIDDEN');

    const createBin = await request(app)
      .post(`/api/v1/locations/${locId}/bins`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'B-01-01' });
    expect(createBin.status).toBe(201);
    const binId = createBin.body.data.id as string;

    const patchBin = await request(app)
      .patch(`/api/v1/locations/${locId}/bins/${binId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'B-01-02' });
    expect(patchBin.status).toBe(200);
    expect(patchBin.body.data.code).toBe('B-01-02');
  });

  it('supports categories, brands, and units CRUD with admin-only writes', async () => {
    const suffix = Date.now();

    // Categories
    const staffCat = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ name: `Cat-${suffix}` });
    expect(staffCat.status).toBe(403);

    const parentCat = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Parent-${suffix}` });
    expect(parentCat.status).toBe(201);
    expect('parentId' in parentCat.body.data).toBe(false);
    const parentId = parentCat.body.data.id as string;
    createdCategoryIds.push(parentId);

    const childCat = await request(app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Child-${suffix}`, parentId });
    expect(childCat.status).toBe(201);
    expect(childCat.body.data.parentId).toBe(parentId);
    const childId = childCat.body.data.id as string;
    createdCategoryIds.push(childId);

    const patchCat = await request(app)
      .patch(`/api/v1/categories/${childId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `ChildUpdated-${suffix}`, parentId: null });
    expect(patchCat.status).toBe(200);
    expect('parentId' in patchCat.body.data).toBe(false);

    const listCat = await request(app)
      .get('/api/v1/categories')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(listCat.status).toBe(200);

    // Brands
    const brandRes = await request(app)
      .post('/api/v1/brands')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Brand-${suffix}` });
    expect(brandRes.status).toBe(201);
    const brandId = brandRes.body.data.id as string;
    createdBrandIds.push(brandId);

    const patchBrand = await request(app)
      .patch(`/api/v1/brands/${brandId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `BrandUpdated-${suffix}` });
    expect(patchBrand.status).toBe(200);

    const listBrands = await request(app)
      .get('/api/v1/brands')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(listBrands.status).toBe(200);

    // Units
    const unitRes = await request(app)
      .post('/api/v1/units')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Carton-${suffix}`, symbol: `ctn${String(suffix).slice(-4)}` });
    expect(unitRes.status).toBe(201);
    const unitId = unitRes.body.data.id as string;
    createdUnitIds.push(unitId);

    const patchUnit = await request(app)
      .patch(`/api/v1/units/${unitId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `LargeCarton-${suffix}` });
    expect(patchUnit.status).toBe(200);

    const listUnits = await request(app)
      .get('/api/v1/units')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(listUnits.status).toBe(200);
  });
});
