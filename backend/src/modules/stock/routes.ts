import type { MovementType } from '@prisma/client';
import { Router, type Request } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import type { StockHealth } from '../../lib/serializers.js';
import {
  assertDateRange,
  assertNoUnknownKeys,
  assertOptionalString,
  assertUuid,
} from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { executeIdempotent, idempotency } from '../../middleware/idempotency.js';
import { requireLocationScope } from '../../middleware/location-scope.js';
import { requireAdmin, requirePermission } from '../../middleware/permission.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as stockService from './service.js';

function actorFromReq(req: Request) {
  return {
    id: req.user!.id,
    name: req.user!.name,
    device: req.header('user-agent'),
    ip: req.ip,
  };
}

export const router = Router();
router.use(authenticate);
router.param('id', uuidParamHandler('id'));

router.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const itemId =
      typeof req.query.itemId === 'string' && req.query.itemId.length > 0
        ? assertUuid(req.query.itemId, 'itemId')
        : undefined;
    const categoryId =
      typeof req.query.categoryId === 'string' && req.query.categoryId.length > 0
        ? assertUuid(req.query.categoryId, 'categoryId')
        : undefined;
    const health =
      typeof req.query.health === 'string'
        ? (req.query.health as StockHealth)
        : undefined;

    const result = await stockService.listStock(
      { ...pagination, q, locationId, itemId, categoryId, health },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.get('/movements', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const itemId =
      typeof req.query.itemId === 'string' && req.query.itemId.length > 0
        ? assertUuid(req.query.itemId, 'itemId')
        : undefined;
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const type =
      typeof req.query.type === 'string' ? (req.query.type as MovementType) : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    assertDateRange(from, to);

    const result = await stockService.listMovements(
      { ...pagination, q, itemId, locationId, type, from, to },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.post('/opening', requireAdmin, idempotency, async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, ['locationId', 'lines']);
    const body = req.body as {
      locationId: string;
      lines: Array<{ itemId: string; qty: number; binId?: string }>;
    };
    if (Array.isArray(body.lines)) {
      for (const line of body.lines) {
        assertNoUnknownKeys(line, ['itemId', 'qty', 'binId']);
      }
    }
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const movements = await stockService.postOpeningStock(tx, body, actorFromReq(req));
        return { statusCode: 201, body: { data: movements } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/in',
  requireLocationScope({ body: 'locationId', required: true }),
  idempotency,
  async (req, res, next) => {
    try {
      const body = req.body as {
        locationId: string;
        lines: Array<{ itemId: string; qty: number; binId?: string }>;
        note?: string;
      };
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const movements = await stockService.postStockIn(
            tx,
            body,
            req.user!,
            actorFromReq(req),
          );
          return { statusCode: 201, body: { data: movements } };
        },
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/out',
  requireLocationScope({ body: 'locationId', required: true }),
  idempotency,
  async (req, res, next) => {
    try {
      const body = req.body as {
        locationId: string;
        lines: Array<{ itemId: string; qty: number; binId?: string }>;
        purpose: 'SALE' | 'INTERNAL' | 'SAMPLE' | 'OTHER';
        reasonCode?: string;
        note?: string;
      };
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const movements = await stockService.postStockOut(tx, body, actorFromReq(req));
          return { statusCode: 201, body: { data: movements } };
        },
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/adjustments',
  requirePermission('approveSmallAdjustments'),
  requireLocationScope({ body: 'locationId', required: true }),
  idempotency,
  async (req, res, next) => {
    try {
      const body = req.body as {
        locationId: string;
        itemId: string;
        binId?: string;
        qtyDelta: number;
        reasonCode: string;
        note?: string;
      };
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const movement = await stockService.postStockAdjustment(
            tx,
            body,
            req.user!,
            actorFromReq(req),
          );
          return { statusCode: 201, body: { data: movement } };
        },
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/bin-moves',
  requireLocationScope({ body: 'locationId', required: true }),
  idempotency,
  async (req, res, next) => {
    try {
      const body = req.body as {
        locationId: string;
        itemId: string;
        fromBinId: string;
        toBinId: string;
        qty: number;
      };
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const movements = await stockService.postBinMove(tx, body, actorFromReq(req));
          return { statusCode: 201, body: { data: movements } };
        },
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);

router.post('/movements/:id/reverse', requireAdmin, idempotency, async (req, res, next) => {
  try {
    const body = req.body as { note: string };
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const movement = await stockService.reverseMovement(
          tx,
          req.params.id,
          body,
          actorFromReq(req),
        );
        return { statusCode: 201, body: { data: movement } };
      },
    });
    sendData(res, result.body.data, result.statusCode);
  } catch (err) {
    next(err);
  }
});
