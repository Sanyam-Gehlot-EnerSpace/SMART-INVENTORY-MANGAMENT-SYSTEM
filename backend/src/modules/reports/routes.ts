import { Router } from 'express';
import { assertDateRange, assertUuid } from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { requireLocationScope } from '../../middleware/location-scope.js';
import { requirePermission } from '../../middleware/permission.js';
import * as reportsService from './service.js';

export const router = Router();
router.use(
  authenticate,
  requirePermission('exportData'),
  requireLocationScope({ query: 'locationId' }),
);

router.get('/stock.csv', async (req, res, next) => {
  try {
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const csv = await reportsService.exportStockCsv({ locationId }, req.user!);
    res
      .status(200)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', 'attachment; filename="stock.csv"')
      .send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/movements.csv', async (req, res, next) => {
  try {
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const from = typeof req.query.from === 'string' ? req.query.from : undefined;
    const to = typeof req.query.to === 'string' ? req.query.to : undefined;
    assertDateRange(from, to);
    const csv = await reportsService.exportMovementsCsv(
      { locationId, from, to },
      req.user!,
    );
    res
      .status(200)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', 'attachment; filename="movements.csv"')
      .send(csv);
  } catch (err) {
    next(err);
  }
});

router.get('/low-stock.csv', async (req, res, next) => {
  try {
    const locationId =
      typeof req.query.locationId === 'string' && req.query.locationId.length > 0
        ? assertUuid(req.query.locationId, 'locationId')
        : undefined;
    const csv = await reportsService.exportLowStockCsv({ locationId }, req.user!);
    res
      .status(200)
      .setHeader('Content-Type', 'text/csv; charset=utf-8')
      .setHeader('Content-Disposition', 'attachment; filename="low-stock.csv"')
      .send(csv);
  } catch (err) {
    next(err);
  }
});
