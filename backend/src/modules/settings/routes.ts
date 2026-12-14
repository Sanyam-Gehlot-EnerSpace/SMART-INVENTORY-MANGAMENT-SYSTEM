import { Router, type Request } from 'express';
import { sendData } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import { requireAdmin } from '../../middleware/permission.js';
import * as settingsService from './service.js';

function actorFromReq(req: Request) {
  return {
    id: req.user!.id,
    device: req.header('user-agent'),
    ip: req.ip,
  };
}

export const router = Router();
router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const settings = await settingsService.getSettings();
    sendData(res, settings);
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAdmin, async (req, res, next) => {
  try {
    const body = req.body as settingsService.SettingsDto;
    const updated = await settingsService.updateSettings(body, actorFromReq(req));
    sendData(res, updated);
  } catch (err) {
    next(err);
  }
});
