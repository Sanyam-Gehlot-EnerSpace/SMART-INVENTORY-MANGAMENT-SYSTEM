import { Router } from 'express';
import { assertUuid } from '../../lib/validators.js';
import { sendData } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/permission.js';
import * as dashboardService from './service.js';

export const router = Router();
router.use(authenticate, requireAdmin);

router.get('/summary', async (req, res, next) => {
  try {
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const summary = await dashboardService.getDashboardSummary(locationId);
    sendData(res, summary);
  } catch (err) {
    next(err);
  }
});
