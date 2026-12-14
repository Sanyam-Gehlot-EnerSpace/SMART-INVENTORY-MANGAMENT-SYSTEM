import { Router } from 'express';
import { sendData } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import * as tasksService from './service.js';

export const router = Router();
router.use(authenticate);

router.get('/my', async (req, res, next) => {
  try {
    const tasks = await tasksService.getMyTasks(req.user!);
    sendData(res, tasks);
  } catch (err) {
    next(err);
  }
});
