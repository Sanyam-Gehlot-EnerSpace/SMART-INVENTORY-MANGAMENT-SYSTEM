import type { Role, UserStatus } from '@prisma/client';
import { Router } from 'express';
import { parsePagination } from '../../lib/paginate.js';
import { sendData, sendList } from '../../lib/respond.js';
import { assertNoUnknownKeys, assertOptionalString } from '../../lib/validators.js';
import type { UserPermissions } from '../../lib/types.js';
import { authenticate } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/permission.js';
import { uuidParamHandler } from '../../middleware/validate-params.js';
import * as usersService from './service.js';

export const router = Router();

router.use(authenticate, requireAdmin);
router.param('id', uuidParamHandler('id'));

router.get('/', async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query as Record<string, unknown>);
    const q = assertOptionalString(req.query.q, 'q', { maxLength: 100 });
    const result = await usersService.listUsers({
      ...pagination,
      q,
    });
    sendList(res, result.users, result.meta);
  } catch (err) {
    next(err);
  }
});

const CREATE_USER_KEYS = ['name', 'email', 'phone', 'role', 'permissions', 'locationIds'] as const;
const UPDATE_USER_KEYS = ['name', 'email', 'phone', 'role', 'status', 'permissions', 'locationIds'] as const;

router.post('/', async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, CREATE_USER_KEYS);
    const body = req.body as {
      name: string;
      email: string;
      phone?: string;
      role: Role;
      permissions: UserPermissions;
      locationIds: string[];
    };
    const created = await usersService.createUser(body, {
      id: req.user!.id,
      device: req.header('user-agent'),
      ip: req.ip,
    });
    sendData(res, created, 201);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const user = await usersService.getUserById(req.params.id);
    sendData(res, user);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    assertNoUnknownKeys(req.body, UPDATE_USER_KEYS);
    const body = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      role?: Role;
      status?: UserStatus;
      permissions?: UserPermissions;
      locationIds?: string[];
    };
    const updated = await usersService.updateUser(req.params.id, body, {
      id: req.user!.id,
      device: req.header('user-agent'),
      ip: req.ip,
    });
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reset-password', async (req, res, next) => {
  try {
    const result = await usersService.resetUserPassword(req.params.id, {
      id: req.user!.id,
      device: req.header('user-agent'),
      ip: req.ip,
    });
    sendData(res, result);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/force-logout', async (req, res, next) => {
  try {
    await usersService.forceLogoutUser(req.params.id, {
      id: req.user!.id,
      device: req.header('user-agent'),
      ip: req.ip,
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
