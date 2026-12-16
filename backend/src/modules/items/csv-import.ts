import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';
import type { AuthUser } from '../../lib/types.js';
import { executeIdempotent } from '../../middleware/idempotency.js';
import type { ActorMeta } from '../master-data/service.js';
import { serializeItem, type SerializedItem } from './serializer.js';

import { MAX_MONEY_VALUE } from '../../lib/validators.js';
const MAX_IMPORT_ROWS = 500;
const MONEY_PATTERN = /^(0|[1-9]\d*)(\.\d{1,2})?$/;

export interface CsvImportRowError {
  row: number;
  sku?: string;
  field: string;
  message: string;
}

export interface CsvImportPreviewRow {
  row: number;
  sku: string;
  name: string;
  barcode?: string;
  categoryId: string;
  categoryName: string;
  brandId?: string;
  brandName?: string;
  unitId: string;
  unitSymbol: string;
  costPrice?: string;
  sellingPrice?: string;
}

export interface CsvImportPreviewResult {
  totalRows: number;
  validCount: number;
  errorCount: number;
  validRows: CsvImportPreviewRow[];
  errors: CsvImportRowError[];
}

export interface CsvImportCommitResult {
  createdCount: number;
  items: SerializedItem[];
}

function normalizeHeader(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export function parseCsvMatrix(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Malformed CSV: unterminated quoted value', [
      { field: 'csv', message: 'Check matching double quotes in your CSV file' },
    ]);
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.length > 0));
}

function parseMoneyOptional(
  value: string,
  row: number,
  sku: string | undefined,
  field: string,
  errors: CsvImportRowError[],
): string | undefined {
  if (!value) return undefined;
  if (!MONEY_PATTERN.test(value)) {
    errors.push({
      row,
      ...(sku ? { sku } : {}),
      field,
      message: 'Must be a non-negative decimal with up to 2 decimal places',
    });
    return undefined;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric > MAX_MONEY_VALUE) {
    errors.push({
      row,
      ...(sku ? { sku } : {}),
      field,
      message: `Must not exceed ${MAX_MONEY_VALUE}`,
    });
    return undefined;
  }
  return numeric.toFixed(2);
}

export async function previewCsvImport(csvText: string): Promise<CsvImportPreviewResult> {
  if (typeof csvText !== 'string' || csvText.trim().length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CSV content is required', [
      { field: 'csv', message: 'Provide CSV content with header row and at least one item' },
    ]);
  }

  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CSV must include a header row and at least one item row', [
      { field: 'csv', message: 'No data rows found in CSV' },
    ]);
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `CSV import supports at most ${MAX_IMPORT_ROWS} rows per batch`,
      [{ field: 'csv', message: `Received ${dataRows.length} rows (max ${MAX_IMPORT_ROWS})` }],
    );
  }

  const headers = matrix[0]!.map(normalizeHeader);
  const idx = {
    sku: headers.indexOf('sku'),
    name: headers.indexOf('name'),
    barcode: headers.indexOf('barcode'),
    category: headers.findIndex((h) => h === 'category' || h === 'categoryid'),
    brand: headers.findIndex((h) => h === 'brand' || h === 'brandid'),
    unit: headers.findIndex((h) => h === 'unit' || h === 'unitid'),
    costPrice: headers.indexOf('costprice'),
    sellingPrice: headers.indexOf('sellingprice'),
  };

  const missingHeaders = [
    idx.sku === -1 ? 'sku' : null,
    idx.name === -1 ? 'name' : null,
    idx.category === -1 ? 'category' : null,
    idx.unit === -1 ? 'unit' : null,
  ].filter((h): h is string => h !== null);

  if (missingHeaders.length > 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Missing required CSV column(s): ${missingHeaders.join(', ')}`,
      missingHeaders.map((h) => ({ field: 'csv', message: `Missing required column "${h}"` })),
    );
  }

  const [categories, brands, units, existingItems] = await prisma.$transaction([
    prisma.category.findMany({ select: { id: true, name: true } }),
    prisma.brand.findMany({ select: { id: true, name: true } }),
    prisma.unit.findMany({ select: { id: true, name: true, symbol: true } }),
    prisma.item.findMany({ select: { sku: true, barcode: true } }),
  ]);

  const categoryByKey = new Map<string, { id: string; name: string }>();
  for (const c of categories) {
    categoryByKey.set(c.id.toLowerCase(), c);
    categoryByKey.set(c.name.trim().toLowerCase(), c);
  }

  const brandByKey = new Map<string, { id: string; name: string }>();
  for (const b of brands) {
    brandByKey.set(b.id.toLowerCase(), b);
    brandByKey.set(b.name.trim().toLowerCase(), b);
  }

  const unitByKey = new Map<string, { id: string; name: string; symbol: string }>();
  for (const u of units) {
    unitByKey.set(u.id.toLowerCase(), u);
    unitByKey.set(u.name.trim().toLowerCase(), u);
    unitByKey.set(u.symbol.trim().toLowerCase(), u);
  }

  const existingSkus = new Set(existingItems.map((i) => i.sku));
  const existingBarcodes = new Set(
    existingItems.map((i) => i.barcode).filter((b): b is string => Boolean(b)),
  );
  const seenSkus = new Set<string>();
  const seenBarcodes = new Set<string>();

  const validRows: CsvImportPreviewRow[] = [];
  const errors: CsvImportRowError[] = [];

  for (let i = 0; i < dataRows.length; i++) {
    const raw = dataRows[i]!;
    const rowNum = i + 2; // 1-indexed including header row
    const get = (col: number) => (col >= 0 ? (raw[col] ?? '').trim() : '');

    const sku = get(idx.sku);
    const name = get(idx.name);
    const barcode = get(idx.barcode);
    const categoryRaw = get(idx.category);
    const brandRaw = get(idx.brand);
    const unitRaw = get(idx.unit);
    const costRaw = get(idx.costPrice);
    const sellingRaw = get(idx.sellingPrice);

    const rowErrors: CsvImportRowError[] = [];

    if (!sku) {
      rowErrors.push({ row: rowNum, field: 'sku', message: 'SKU is required' });
    } else if (sku.length > 64 || /\s/.test(sku)) {
      rowErrors.push({
        row: rowNum,
        sku,
        field: 'sku',
        message: 'SKU must be 1–64 non-whitespace characters',
      });
    } else if (seenSkus.has(sku)) {
      rowErrors.push({ row: rowNum, sku, field: 'sku', message: 'Duplicate SKU inside CSV file' });
    } else if (existingSkus.has(sku)) {
      rowErrors.push({ row: rowNum, sku, field: 'sku', message: 'SKU already exists in catalog' });
    } else {
      seenSkus.add(sku);
    }

    if (!name) {
      rowErrors.push({
        row: rowNum,
        ...(sku ? { sku } : {}),
        field: 'name',
        message: 'Item name is required',
      });
    } else if (name.length > 160) {
      rowErrors.push({
        row: rowNum,
        ...(sku ? { sku } : {}),
        field: 'name',
        message: 'Name exceeds 160 characters',
      });
    }

    if (barcode) {
      if (barcode.length > 64) {
        rowErrors.push({
          row: rowNum,
          ...(sku ? { sku } : {}),
          field: 'barcode',
          message: 'Barcode exceeds 64 characters',
        });
      } else if (seenBarcodes.has(barcode)) {
        rowErrors.push({
          row: rowNum,
          ...(sku ? { sku } : {}),
          field: 'barcode',
          message: 'Duplicate barcode inside CSV file',
        });
      } else if (existingBarcodes.has(barcode)) {
        rowErrors.push({
          row: rowNum,
          ...(sku ? { sku } : {}),
          field: 'barcode',
          message: 'Barcode already exists in catalog',
        });
      } else {
        seenBarcodes.add(barcode);
      }
    }

    const cat = categoryByKey.get(categoryRaw.toLowerCase());
    if (!categoryRaw || !cat) {
      rowErrors.push({
        row: rowNum,
        ...(sku ? { sku } : {}),
        field: 'category',
        message: categoryRaw
          ? `Unknown category "${categoryRaw}"`
          : 'Category is required',
      });
    }

    let brand: { id: string; name: string } | undefined;
    if (brandRaw) {
      brand = brandByKey.get(brandRaw.toLowerCase());
      if (!brand) {
        rowErrors.push({
          row: rowNum,
          ...(sku ? { sku } : {}),
          field: 'brand',
          message: `Unknown brand "${brandRaw}"`,
        });
      }
    }

    const unit = unitByKey.get(unitRaw.toLowerCase());
    if (!unitRaw || !unit) {
      rowErrors.push({
        row: rowNum,
        ...(sku ? { sku } : {}),
        field: 'unit',
        message: unitRaw ? `Unknown unit "${unitRaw}"` : 'Unit is required',
      });
    }

    const costPrice = parseMoneyOptional(costRaw, rowNum, sku || undefined, 'costPrice', rowErrors);
    const sellingPrice = parseMoneyOptional(
      sellingRaw,
      rowNum,
      sku || undefined,
      'sellingPrice',
      rowErrors,
    );

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
    } else {
      validRows.push({
        row: rowNum,
        sku,
        name,
        ...(barcode ? { barcode } : {}),
        categoryId: cat!.id,
        categoryName: cat!.name,
        ...(brand ? { brandId: brand.id, brandName: brand.name } : {}),
        unitId: unit!.id,
        unitSymbol: unit!.symbol,
        ...(costPrice ? { costPrice } : {}),
        ...(sellingPrice ? { sellingPrice } : {}),
      });
    }
  }

  return {
    totalRows: dataRows.length,
    validCount: validRows.length,
    errorCount: errors.length,
    validRows,
    errors,
  };
}

export async function commitCsvImport(
  csvText: string,
  user: AuthUser,
  actor: ActorMeta,
  idem: { key: string; requestHash: string },
): Promise<{ statusCode: number; body: { data: CsvImportCommitResult } }> {
  const preview = await previewCsvImport(csvText);
  if (preview.errors.length > 0 || preview.validRows.length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Fix CSV row validation errors before importing',
      preview.errors.slice(0, 20).map((e) => ({
        field: `row:${e.row}:${e.field}`,
        message: e.message,
      })),
    );
  }

  return executeIdempotent<{ data: CsvImportCommitResult }>({
    userId: user.id,
    key: idem.key,
    requestHash: idem.requestHash,
    fn: async (tx) => {
      const created = [];
      for (const row of preview.validRows) {
        const item = await tx.item.create({
          data: {
            sku: row.sku,
            name: row.name,
            barcode: row.barcode ?? null,
            categoryId: row.categoryId,
            brandId: row.brandId ?? null,
            unitId: row.unitId,
            costPrice: row.costPrice ?? null,
            sellingPrice: row.sellingPrice ?? null,
            archived: false,
          },
        });
        created.push(serializeItem(item, user));
      }

      await writeAuditLog(tx, {
        userId: actor.id,
        action: 'ITEMS_BULK_IMPORTED',
        entity: 'item',
        entityId: created[0]?.id,
        new: {
          createdCount: created.length,
          skus: created.map((i) => i.sku),
        },
        device: actor.device,
        ip: actor.ip,
      });

      return {
        statusCode: 201,
        body: {
          data: {
            createdCount: created.length,
            items: created,
          },
        },
      };
    },
  });
}
