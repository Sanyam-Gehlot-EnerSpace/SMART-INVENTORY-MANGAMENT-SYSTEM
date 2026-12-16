import { Router, type Request } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import { assertNoUnknownKeys, assertOptionalString, assertUuid } from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { idempotency } from '../../middleware/idempotency.js';
import { requireAdmin, requirePermission } from '../../middleware/permission.js';
import * as csvImport from './csv-import.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as itemsService from './service.js';

function actorFromReq(req: Request) {
  return {
    id: req.user!.id,
    device: req.header('user-agent'),
    ip: req.ip,
  };
}

function parseOptionalBoolean(val: unknown): boolean | undefined {
  if (typeof val === 'boolean') {
    return val;
  }
  if (val === 'true') {
    return true;
  }
  if (val === 'false') {
    return false;
  }
  return undefined;
}

export const router = Router();
router.use(authenticate);
router.param('id', uuidParamHandler('id'));

router.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const categoryId =
      typeof req.query.categoryId === 'string' && req.query.categoryId.length > 0
        ? assertUuid(req.query.categoryId, 'categoryId')
        : undefined;
    const archived = parseOptionalBoolean(req.query.archived);

    const result = await itemsService.listItems(
      { ...pagination, q, categoryId, archived },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.post('/', requirePermission('editItems'), async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, [
      'sku',
      'name',
      'barcode',
      'categoryId',
      'brandId',
      'unitId',
      'imageUrl',
      'costPrice',
      'sellingPrice',
    ]);
    const body = req.body as {
      sku: string;
      name: string;
      barcode?: string;
      categoryId: string;
      brandId?: string;
      unitId: string;
      imageUrl?: string;
      costPrice?: string;
      sellingPrice?: string;
    };
    const created = await itemsService.createItem(body, req.user!, actorFromReq(req));
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

// Must precede /:id
router.post('/import/preview', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { csv: string };
    const result = await csvImport.previewCsvImport(body.csv);
    sendData(res, result);
  } catch (err) {
    next(err);
  }
});

router.post('/import', requireAdmin, idempotency, async (req, res, next) => {
  try {
    const body = req.body as { csv: string };
    const result = await csvImport.commitCsvImport(
      body.csv,
      req.user!,
      actorFromReq(req),
      req.idempotency!,
    );
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.get('/lookup', async (req, res, next) => {
  try {
    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!code || code.length > 64) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Lookup code must be between 1 and 64 characters',
          details: [{ field: 'code', message: 'Must be 1-64 characters' }],
        },
      });
      return;
    }
    const result = await itemsService.lookupItem(code, req.user!);
    sendData(res, result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const item = await itemsService.getItemById(req.params.id, req.user!);
    sendData(res, item);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requirePermission('editItems'), async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, [
      'sku',
      'name',
      'barcode',
      'categoryId',
      'brandId',
      'unitId',
      'imageUrl',
      'costPrice',
      'sellingPrice',
      'archived',
    ]);
    const body = req.body as {
      sku?: string;
      name?: string;
      barcode?: string;
      categoryId?: string;
      brandId?: string;
      unitId?: string;
      imageUrl?: string;
      costPrice?: string;
      sellingPrice?: string;
      archived?: boolean;
    };
    const updated = await itemsService.updateItem(
      req.params.id,
      body,
      req.user!,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

router.put('/:id/reorder-rules', requireAdmin, async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, ['rules']);
    const body = req.body as {
      rules: Array<{ locationId: string; min: number; max: number; reorderLevel: number }>;
    };
    const rules = await itemsService.setItemReorderRules(
      req.params.id,
      body.rules,
      actorFromReq(req),
    );
    sendData(res, rules);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/barcode',
  requirePermission('editItems'),
  idempotency,
  async (req, res, next) => {
    try {
      const result = await itemsService.generateItemBarcode(
        req.params.id,
        req.user!,
        actorFromReq(req),
        req.idempotency!,
      );
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);
