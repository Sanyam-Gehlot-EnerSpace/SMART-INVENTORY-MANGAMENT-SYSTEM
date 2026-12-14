import type { LocationType } from '@prisma/client';
import { Router, type Request } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import { assertOptionalString } from '../../lib/validators.js';
import { authenticate } from '../../middleware/auth.js';
import { requireLocationScope } from '../../middleware/location-scope.js';
import { requireAdmin } from '../../middleware/permission.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as masterDataService from './service.js';

function actorFromReq(req: Request) {
  return {
    id: req.user!.id,
    device: req.header('user-agent'),
    ip: req.ip,
  };
}

export const locationsRouter = Router();
locationsRouter.use(authenticate);
locationsRouter.param('id', uuidParamHandler('id'));
locationsRouter.param('binId', uuidParamHandler('binId'));

locationsRouter.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const purpose =
      req.locationPurpose ??
      (typeof req.query.purpose === 'string' ? req.query.purpose : undefined);
    const result = await masterDataService.listLocations(
      { ...pagination, q, purpose },
      req.user!,
    );
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

locationsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as {
      name: string;
      code: string;
      type: LocationType;
      active?: boolean;
      allowNegative?: boolean;
    };
    const created = await masterDataService.createLocation(body, actorFromReq(req));
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

locationsRouter.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as {
      name?: string;
      code?: string;
      type?: LocationType;
      active?: boolean;
      allowNegative?: boolean;
    };
    const updated = await masterDataService.updateLocation(
      req.params.id,
      body,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

locationsRouter.get(
  '/:id/bins',
  requireLocationScope({ param: 'id', required: true }),
  async (req, res, next) => {
    try {
      const pagination = parsePagination(req.query as Record<string, unknown>);
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const result = await masterDataService.listBins({
        locationId: req.params.id,
        ...pagination,
        q,
      });
      sendList(res, result.data, result.meta);
    } catch (err) {
      next(err);
    }
  },
);

locationsRouter.post('/:id/bins', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { code: string };
    const created = await masterDataService.createBin(
      req.params.id,
      body,
      actorFromReq(req),
    );
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

locationsRouter.patch('/:id/bins/:binId', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { code: string };
    const updated = await masterDataService.updateBin(
      req.params.id,
      req.params.binId,
      body,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

export const categoriesRouter = Router();
categoriesRouter.use(authenticate);
categoriesRouter.param('id', uuidParamHandler('id'));

categoriesRouter.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const result = await masterDataService.listCategories({ ...pagination, q });
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

categoriesRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name: string; parentId?: string };
    const created = await masterDataService.createCategory(body, actorFromReq(req));
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

categoriesRouter.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name?: string; parentId?: string | null };
    const updated = await masterDataService.updateCategory(
      req.params.id,
      body,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

export const brandsRouter = Router();
brandsRouter.use(authenticate);
brandsRouter.param('id', uuidParamHandler('id'));

brandsRouter.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const result = await masterDataService.listBrands({ ...pagination, q });
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

brandsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name: string };
    const created = await masterDataService.createBrand(body, actorFromReq(req));
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

brandsRouter.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name: string };
    const updated = await masterDataService.updateBrand(
      req.params.id,
      body,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

export const unitsRouter = Router();
unitsRouter.use(authenticate);
unitsRouter.param('id', uuidParamHandler('id'));

unitsRouter.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const result = await masterDataService.listUnits({ ...pagination, q });
    sendList(res, result.data, result.meta);
  } catch (err) {
    next(err);
  }
});

unitsRouter.post('/', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name: string; symbol: string };
    const created = await masterDataService.createUnit(body, actorFromReq(req));
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

unitsRouter.patch('/:id', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as { name?: string; symbol?: string };
    const updated = await masterDataService.updateUnit(
      req.params.id,
      body,
      actorFromReq(req),
    );
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

export const router = locationsRouter;
