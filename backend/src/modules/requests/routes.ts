import type { RequestStatus, RequestType } from '@prisma/client';
import { Router, type Request } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import { assertOptionalString } from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { executeIdempotent, idempotency } from '../../middleware/idempotency.js';
import { requireLocationScope } from '../../middleware/location-scope.js';
import { requireAdmin } from '../../middleware/permission.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as requestsService from './service.js';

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
      typeof req.query.status === 'string' ? (req.query.status as RequestStatus) : undefined;
    const type =
      typeof req.query.type === 'string' ? (req.query.type as RequestType) : undefined;

    const result = await requestsService.listRequests(
      { ...pagination, q, status, type },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireLocationScope({ body: 'locationId', required: true }),
  idempotency,
  async (req, res, next) => {
    try {
      const body = req.body as requestsService.RequestPayloadInput;
      const result = await executeIdempotent({
        userId: req.user!.id,
        key: req.idempotency!.key,
        requestHash: req.idempotency!.requestHash,
        fn: async (tx) => {
          const created = await requestsService.createRequest(
            tx,
            body,
            req.user!,
            actorFromReq(req),
          );
          return { statusCode: 201, body: { data: created } };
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
    const record = await requestsService.getRequestById(req.params.id, req.user!);
    sendData(res, record);
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id',
  requireLocationScope({ body: 'locationId', required: true }),
  async (req, res, next) => {
    try {
      const body = req.body as requestsService.RequestPayloadInput;
      const updated = await requestsService.resubmitRequest(
        req.params.id,
        body,
        req.user!,
        actorFromReq(req),
      );
      sendData(res, updated);
    } catch (err) {
      next(err);
    }
  },
);

router.post('/:id/cancel', idempotency, async (req, res, next) => {
  try {
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const updated = await requestsService.cancelRequest(
          tx,
          req.params.id,
          req.user!,
          actorFromReq(req),
        );
        return { statusCode: 200, body: { data: updated } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/decision', requireAdmin, idempotency, async (req, res, next) => {
  try {
    const body = req.body as {
      decision: 'APPROVE' | 'REJECT' | 'SEND_BACK';
      qtyDelta?: number;
      comment?: string;
    };
    const result = await executeIdempotent({
      userId: req.user!.id,
      key: req.idempotency!.key,
      requestHash: req.idempotency!.requestHash,
      fn: async (tx) => {
        const updated = await requestsService.decideRequest(
          tx,
          req.params.id,
          body,
          req.user!,
          actorFromReq(req),
        );
        return { statusCode: 200, body: { data: updated } };
      },
    });
    res.status(result.statusCode).json(result.body);
  } catch (err) {
    next(err);
  }
});
