import type { TransferStatus } from '@prisma/client';
import { Router, type Request } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import {
  assertNoUnknownKeys,
  assertOptionalString,
  assertUuid,
} from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { executeIdempotent, idempotency } from '../../middleware/idempotency.js';
import { requireAdmin, requirePermission } from '../../middleware/permission.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as transfersService from './service.js';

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
    const status =
      typeof req.query.status === 'string'
        ? (req.query.status as TransferStatus)
        : undefined;
    const direction =
      req.query.direction === 'in' || req.query.direction === 'out'
        ? req.query.direction
        : undefined;
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;

    const result = await transfersService.listTransfers(
      { ...pagination, q, status, direction, locationId },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('createTransfers'),
  idempotency,
  async (req, res, next) => {
    try {
      assertNoUnknownKeys(req.body, ['fromLocationId', 'toLocationId', 'lines']);
      const body = req.body as {
        fromLocationId: string;
        toLocationId: string;
        lines: Array<{ itemId: string; qty: number }>;
      };
      if (Array.isArray(body.lines)) {
        for (const line of body.lines) {
          assertNoUnknownKeys(line, ['itemId', 'qty']);
        }
      }
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const transfer = await transfersService.createTransfer(
            tx,
            body,
            req.user!,
            actorFromReq(req),
          );
          return { statusCode: 201, body: { data: transfer } };
        },
      });
      res.status(result.statusCode).json(result.body);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id', async (req, res, next) => {
  try {
    const transfer = await transfersService.getTransferById(req.params.id, req.user!);
    sendData(res, transfer);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/decision', requireAdmin, idempotency, async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, ['decision', 'comment']);
    const body = req.body as { decision: 'APPROVE' | 'REJECT'; comment?: string };
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const transfer = await transfersService.decideTransfer(
          tx,
          req.params.id,
          body,
          req.user!,
          actorFromReq(req),
        );
        return { statusCode: 200, body: { data: transfer } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/receive', idempotency, async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, ['lines']);
    const body = req.body as {
      lines: Array<{ itemId: string; receivedQty: number }>;
    };
    if (Array.isArray(body.lines)) {
      for (const line of body.lines) {
        assertNoUnknownKeys(line, ['itemId', 'receivedQty']);
      }
    }
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const transfer = await transfersService.receiveTransfer(
          tx,
          req.params.id,
          body,
          req.user!,
          actorFromReq(req),
        );
        return { statusCode: 200, body: { data: transfer } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/resolve', requireAdmin, idempotency, async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, ['action', 'note']);
    const body = req.body as { action: 'ACCEPT' | 'ADJUST_SOURCE'; note: string };
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const transfer = await transfersService.resolveTransfer(
          tx,
          req.params.id,
          body,
          req.user!,
          actorFromReq(req),
        );
        return { statusCode: 200, body: { data: transfer } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});
