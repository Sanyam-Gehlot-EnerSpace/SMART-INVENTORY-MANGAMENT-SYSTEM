import { Router } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as notificationsService from './service.js';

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
    const unread = parseOptionalBoolean(req.query.unread);
    const result = await notificationsService.listNotifications(
      { ...pagination, unread },
      req.user!.id,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/read', async (req, res, next) => {
  try {
    const updated = await notificationsService.markNotificationRead(
      req.params.id,
      req.user!.id,
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});
