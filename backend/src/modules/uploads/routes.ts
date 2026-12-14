import { Router, type Request } from 'express';
import { sendData } from '../../lib/respond.js';
import { authenticate } from '../../middleware/auth.js';
import { saveUploadedImage } from './service.js';

export const router = Router();
router.use(authenticate);

function extractFile(req: Request) {
  if (req.file) {
    return req.file;
  }
  const files = req.files;
  if (Array.isArray(files)) {
    return files.find((entry) => entry.fieldname === 'file') ?? files[0];
  }
  if (files && typeof files === 'object') {
    const fieldFiles = (files as Record<string, Express.Multer.File[]>)['file'];
    return Array.isArray(fieldFiles) ? fieldFiles[0] : undefined;
  }
  return undefined;
}

router.post('/', async (req, res, next) => {
  try {
    const uploaded = await saveUploadedImage(extractFile(req), {
      id: req.user!.id,
      device: req.header('user-agent'),
      ip: req.ip,
    });
    sendData(res, uploaded, 201);
  } catch (err) {
    next(err);
  }
});
