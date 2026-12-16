import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient, Role, UserStatus, LocationType, MovementType } from '@prisma/client';
import argon2 from 'argon2';

const DEFAULT_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@1234';
const DEFAULT_STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Staff@1234';

const SEED_ITEMS: Array<{
  sku: string;
  name: string;
  barcode: string;
  categoryKey: string;
  brandKey: string;
  unitSymbol: string;
  costPrice: string;
  sellingPrice: string;
  openingQty: number;
  reorderLevel: number;
  min: number;
  max: number;
}> = [
  { sku: 'SKU-001', name: 'Cordless Drill 18V', barcode: '8901234567890', categoryKey: 'Power Tools', brandKey: 'Bosch', unitSymbol: 'pcs', costPrice: '950.00', sellingPrice: '1250.50', openingQty: 25, reorderLevel: 10, min: 5, max: 50 },
  { sku: 'SKU-002', name: 'Safety Helmet', barcode: '8901234567891', categoryKey: 'Safety Gear', brandKey: '3M', unitSymbol: 'pcs', costPrice: '180.00', sellingPrice: '250.00', openingQty: 3, reorderLevel: 10, min: 5, max: 40 },
  { sku: 'SKU-003', name: 'Insulated Copper Cable 10m', barcode: '8901234567892', categoryKey: 'Electrical', brandKey: 'Stanley', unitSymbol: 'm', costPrice: '320.00', sellingPrice: '450.00', openingQty: 2, reorderLevel: 10, min: 5, max: 60 },
  { sku: 'SKU-004', name: 'Angle Grinder 850W', barcode: '8901234567893', categoryKey: 'Power Tools', brandKey: 'Makita', unitSymbol: 'pcs', costPrice: '2100.00', sellingPrice: '2799.00', openingQty: 18, reorderLevel: 6, min: 3, max: 30 },
  { sku: 'SKU-005', name: 'Impact Driver Kit', barcode: '8901234567894', categoryKey: 'Power Tools', brandKey: 'Bosch', unitSymbol: 'pcs', costPrice: '3400.00', sellingPrice: '4200.00', openingQty: 14, reorderLevel: 5, min: 2, max: 25 },
  { sku: 'SKU-006', name: 'Safety Goggles Clear', barcode: '8901234567895', categoryKey: 'Safety Gear', brandKey: '3M', unitSymbol: 'pcs', costPrice: '95.00', sellingPrice: '149.00', openingQty: 40, reorderLevel: 12, min: 6, max: 80 },
  { sku: 'SKU-007', name: 'Cut-Resistant Gloves', barcode: '8901234567896', categoryKey: 'Safety Gear', brandKey: '3M', unitSymbol: 'pack', costPrice: '210.00', sellingPrice: '299.00', openingQty: 30, reorderLevel: 10, min: 5, max: 60 },
  { sku: 'SKU-008', name: 'N95 Dust Respirator', barcode: '8901234567897', categoryKey: 'Safety Gear', brandKey: '3M', unitSymbol: 'box', costPrice: '450.00', sellingPrice: '620.00', openingQty: 22, reorderLevel: 8, min: 4, max: 50 },
  { sku: 'SKU-009', name: 'Digital Multimeter', barcode: '8901234567898', categoryKey: 'Electrical', brandKey: 'Stanley', unitSymbol: 'pcs', costPrice: '780.00', sellingPrice: '1050.00', openingQty: 16, reorderLevel: 5, min: 3, max: 30 },
  { sku: 'SKU-010', name: 'MCB Circuit Breaker 32A', barcode: '8901234567899', categoryKey: 'Electrical', brandKey: 'Bosch', unitSymbol: 'pcs', costPrice: '190.00', sellingPrice: '260.00', openingQty: 50, reorderLevel: 15, min: 8, max: 100 },
  { sku: 'SKU-011', name: 'PVC Electrical Tape', barcode: '8901234567900', categoryKey: 'Electrical', brandKey: '3M', unitSymbol: 'pack', costPrice: '110.00', sellingPrice: '165.00', openingQty: 60, reorderLevel: 20, min: 10, max: 120 },
  { sku: 'SKU-012', name: 'Hex Bolt M8x40', barcode: '8901234567901', categoryKey: 'Fasteners', brandKey: 'Stanley', unitSymbol: 'box', costPrice: '240.00', sellingPrice: '340.00', openingQty: 45, reorderLevel: 15, min: 8, max: 90 },
  { sku: 'SKU-013', name: 'Wood Screw 50mm', barcode: '8901234567902', categoryKey: 'Fasteners', brandKey: 'Stanley', unitSymbol: 'box', costPrice: '175.00', sellingPrice: '250.00', openingQty: 38, reorderLevel: 12, min: 6, max: 80 },
  { sku: 'SKU-014', name: 'Wall Anchor Plug 8mm', barcode: '8901234567903', categoryKey: 'Fasteners', brandKey: 'Bosch', unitSymbol: 'pack', costPrice: '85.00', sellingPrice: '130.00', openingQty: 75, reorderLevel: 20, min: 10, max: 150 },
  { sku: 'SKU-015', name: 'Rotary Hammer SDS-Plus', barcode: '8901234567904', categoryKey: 'Power Tools', brandKey: 'Makita', unitSymbol: 'pcs', costPrice: '4200.00', sellingPrice: '5490.00', openingQty: 10, reorderLevel: 4, min: 2, max: 20 },
  { sku: 'SKU-016', name: 'Jigsaw Variable Speed', barcode: '8901234567905', categoryKey: 'Power Tools', brandKey: 'Bosch', unitSymbol: 'pcs', costPrice: '2600.00', sellingPrice: '3350.00', openingQty: 12, reorderLevel: 4, min: 2, max: 24 },
  { sku: 'SKU-017', name: 'High-Vis Safety Vest', barcode: '8901234567906', categoryKey: 'Safety Gear', brandKey: '3M', unitSymbol: 'pcs', costPrice: '140.00', sellingPrice: '210.00', openingQty: 35, reorderLevel: 10, min: 5, max: 70 },
  { sku: 'SKU-018', name: 'LED Work Floodlight 50W', barcode: '8901234567907', categoryKey: 'Electrical', brandKey: 'Makita', unitSymbol: 'pcs', costPrice: '1150.00', sellingPrice: '1550.00', openingQty: 15, reorderLevel: 5, min: 3, max: 30 },
  { sku: 'SKU-019', name: 'Stainless Washer M10', barcode: '8901234567908', categoryKey: 'Fasteners', brandKey: 'Stanley', unitSymbol: 'box', costPrice: '130.00', sellingPrice: '195.00', openingQty: 55, reorderLevel: 15, min: 8, max: 100 },
  { sku: 'SKU-020', name: 'Tape Measure 5m', barcode: '8901234567909', categoryKey: 'Fasteners', brandKey: 'Stanley', unitSymbol: 'pcs', costPrice: '160.00', sellingPrice: '235.00', openingQty: 28, reorderLevel: 8, min: 4, max: 60 },
];

export async function runSeed(client?: PrismaClient): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
    throw new Error(
      'Refusing to seed demo credentials/data in production. Use "npm run admin:create" instead.',
    );
  }
  const prisma = client ?? new PrismaClient();
  const shouldDisconnect = !client;

  try {
    // 1. Locations (2 locations)
    const mainWarehouse = await prisma.location.upsert({
      where: { code: 'WH-MAIN' },
      update: { name: 'Main Warehouse', type: LocationType.WAREHOUSE, active: true, allowNegative: false },
      create: { name: 'Main Warehouse', code: 'WH-MAIN', type: LocationType.WAREHOUSE, active: true, allowNegative: false },
    });

    const storeA = await prisma.location.upsert({
      where: { code: 'ST-A' },
      update: { name: 'Store A', type: LocationType.STORE, active: true, allowNegative: false },
      create: { name: 'Store A', code: 'ST-A', type: LocationType.STORE, active: true, allowNegative: false },
    });

    // Bins
    const mainBin = await prisma.bin.upsert({
      where: { locationId_code: { locationId: mainWarehouse.id, code: 'A-01-01' } },
      update: {},
      create: { locationId: mainWarehouse.id, code: 'A-01-01' },
    });

    await prisma.bin.upsert({
      where: { locationId_code: { locationId: mainWarehouse.id, code: 'A-01-02' } },
      update: {},
      create: { locationId: mainWarehouse.id, code: 'A-01-02' },
    });

    await prisma.bin.upsert({
      where: { locationId_code: { locationId: storeA.id, code: 'S-01-01' } },
      update: {},
      create: { locationId: storeA.id, code: 'S-01-01' },
    });

    // 2. Users (1 admin, 1 staff assigned to 1 of 2 locations)
    const adminPasswordHash = await argon2.hash(DEFAULT_ADMIN_PASSWORD);
    const staffPasswordHash = await argon2.hash(DEFAULT_STAFF_PASSWORD);

    const adminUser = await prisma.user.upsert({
      where: { email: 'admin@smartinventory.local' },
      update: {
        name: 'Pranjal Shah',
        phone: '9800000001',
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
        failedLogins: 0,
        permissions: {
          viewCost: true,
          editItems: true,
          createTransfers: true,
          exportData: true,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 999999,
        },
      },
      create: {
        name: 'Pranjal Shah',
        email: 'admin@smartinventory.local',
        phone: '9800000001',
        passwordHash: adminPasswordHash,
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
        permissions: {
          viewCost: true,
          editItems: true,
          createTransfers: true,
          exportData: true,
          printLabels: true,
          approveSmallAdjustments: true,
          approvalLimitQty: 999999,
        },
      },
    });

    const staffUser = await prisma.user.upsert({
      where: { email: 'staff@smartinventory.local' },
      update: {
        name: 'Sanyam Gehlot',
        phone: '9876543210',
        role: Role.STAFF,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
        failedLogins: 0,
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
      create: {
        name: 'Sanyam Gehlot',
        email: 'staff@smartinventory.local',
        phone: '9876543210',
        passwordHash: staffPasswordHash,
        role: Role.STAFF,
        status: UserStatus.ACTIVE,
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
      },
    });

    // Assign admin to both locations; staff to 1 of 2 locations (Main Warehouse)
    await prisma.userLocation.deleteMany({ where: { userId: { in: [adminUser.id, staffUser.id] } } });
    await prisma.userLocation.createMany({
      data: [
        { userId: adminUser.id, locationId: mainWarehouse.id },
        { userId: adminUser.id, locationId: storeA.id },
        { userId: staffUser.id, locationId: mainWarehouse.id },
      ],
    });

    // 3. Categories, Brands, Units
    const categoryNames = ['Power Tools', 'Safety Gear', 'Electrical', 'Fasteners'];
    const categoryMap = new Map<string, string>();
    for (const name of categoryNames) {
      let existing = await prisma.category.findFirst({ where: { name, parentId: null } });
      if (!existing) {
        existing = await prisma.category.create({ data: { name } });
      }
      categoryMap.set(name, existing.id);
    }

    const brandNames = ['Bosch', 'Makita', '3M', 'Stanley'];
    const brandMap = new Map<string, string>();
    for (const name of brandNames) {
      const brand = await prisma.brand.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      brandMap.set(name, brand.id);
    }

    const unitDefs = [
      { name: 'Piece', symbol: 'pcs' },
      { name: 'Box', symbol: 'box' },
      { name: 'Meter', symbol: 'm' },
      { name: 'Pack', symbol: 'pack' },
    ];
    const unitMap = new Map<string, string>();
    for (const u of unitDefs) {
      const unit = await prisma.unit.upsert({
        where: { symbol: u.symbol },
        update: { name: u.name },
        create: { name: u.name, symbol: u.symbol },
      });
      unitMap.set(u.symbol, unit.id);
    }

    // 4. 20 Items with barcodes, reorder rules, and opening stock (including 2 low-stock items)
    for (const itemDef of SEED_ITEMS) {
      const item = await prisma.item.upsert({
        where: { sku: itemDef.sku },
        update: {
          name: itemDef.name,
          barcode: itemDef.barcode,
          categoryId: categoryMap.get(itemDef.categoryKey)!,
          brandId: brandMap.get(itemDef.brandKey)!,
          unitId: unitMap.get(itemDef.unitSymbol)!,
          costPrice: itemDef.costPrice,
          sellingPrice: itemDef.sellingPrice,
          archived: false,
        },
        create: {
          sku: itemDef.sku,
          name: itemDef.name,
          barcode: itemDef.barcode,
          categoryId: categoryMap.get(itemDef.categoryKey)!,
          brandId: brandMap.get(itemDef.brandKey)!,
          unitId: unitMap.get(itemDef.unitSymbol)!,
          costPrice: itemDef.costPrice,
          sellingPrice: itemDef.sellingPrice,
          archived: false,
        },
      });

      await prisma.reorderRule.upsert({
        where: { itemId_locationId: { itemId: item.id, locationId: mainWarehouse.id } },
        update: {
          min: itemDef.min,
          max: itemDef.max,
          reorderLevel: itemDef.reorderLevel,
        },
        create: {
          itemId: item.id,
          locationId: mainWarehouse.id,
          min: itemDef.min,
          max: itemDef.max,
          reorderLevel: itemDef.reorderLevel,
        },
      });

      const existingOpening = await prisma.stockMovement.findFirst({
        where: {
          itemId: item.id,
          locationId: mainWarehouse.id,
          type: MovementType.OPENING,
        },
      });

      if (!existingOpening) {
        await prisma.$transaction(async (tx) => {
          await tx.stockMovement.create({
            data: {
              type: MovementType.OPENING,
              itemId: item.id,
              locationId: mainWarehouse.id,
              binId: mainBin.id,
              qty: itemDef.openingQty,
              reasonCode: 'OPENING_BALANCE',
              note: 'Initial seeded opening stock',
              userId: adminUser.id,
              approvedById: adminUser.id,
            },
          });

          await tx.stockBalance.upsert({
            where: {
              itemId_locationId_binId: {
                itemId: item.id,
                locationId: mainWarehouse.id,
                binId: mainBin.id,
              },
            },
            update: {
              onHand: itemDef.openingQty,
            },
            create: {
              itemId: item.id,
              locationId: mainWarehouse.id,
              binId: mainBin.id,
              onHand: itemDef.openingQty,
              reserved: 0,
              damaged: 0,
            },
          });
        });
      }
    }

    // 5. Default system settings
    await prisma.setting.upsert({
      where: { key: 'system' },
      update: {},
      create: {
        key: 'system',
        transferApprovalQty: 0,
        adjustmentApprovalQty: 5,
        photoRequiredAboveQty: 3,
        reasonCodes: [
          { code: 'BROKEN_IN_HANDLING', label: 'Broken during handling', appliesTo: ['DAMAGE', 'ADJUSTMENT'] },
          { code: 'CYCLE_COUNT_VARIANCE', label: 'Cycle count variance', appliesTo: ['ADJUSTMENT'] },
          { code: 'EXPIRED_SHELF', label: 'Expired on shelf', appliesTo: ['EXPIRED', 'WRITE_OFF'] },
          { code: 'SUPPLIER_DEFECT', label: 'Supplier defect', appliesTo: ['DAMAGE', 'WRITE_OFF'] },
        ],
      },
    });

    console.log('Seed completed successfully.');
    console.log('Dev Logins:');
    console.log(`  ADMIN -> email: admin@smartinventory.local | phone: +919800000001 | password: ${DEFAULT_ADMIN_PASSWORD}`);
    console.log(`  STAFF -> email: staff@smartinventory.local | phone: +919876543210 | password: ${DEFAULT_STAFF_PASSWORD} (assigned to WH-MAIN only)`);
  } finally {
    if (shouldDisconnect) {
      await prisma.$disconnect();
    }
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  runSeed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
