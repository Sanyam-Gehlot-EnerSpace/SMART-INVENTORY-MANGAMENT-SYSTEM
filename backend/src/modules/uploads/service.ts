import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { put } from '@vercel/blob';
import { env } from '../../config/env.js';
import { writeAuditLog } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { AppError } from '../../lib/errors.js';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export interface UploadedFileInput {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname?: string;
}

export interface UploadActor {
  id: string;
  device?: string;
  ip?: string;
}

function detectImageExtension(buffer: Buffer, mimetype: string): '.jpg' | '.png' | null {
  const isJpegMagic =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPngMagic =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  if (isJpegMagic && (mimetype === 'image/jpeg' || mimetype === 'image/jpg' || mimetype === 'application/octet-stream')) {
    return '.jpg';
  }
  if (isPngMagic && (mimetype === 'image/png' || mimetype === 'application/octet-stream')) {
    return '.png';
  }
  return null;
}

export async function saveUploadedImage(
  file: UploadedFileInput | undefined,
  actor: UploadActor,
): Promise<{ url: string }> {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Image file is required');
  }

  if (file.buffer.length > MAX_UPLOAD_BYTES || file.size > MAX_UPLOAD_BYTES) {
    throw new AppError(400, 'VALIDATION_ERROR', 'File exceeds maximum allowed size of 4 MB');
  }

  const ext = detectImageExtension(file.buffer, file.mimetype.toLowerCase());
  if (!ext) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Only valid JPEG and PNG images are allowed');
  }

  const fileId = crypto.randomUUID();
  const filename = `${fileId}${ext}`;
  const mimeType = ext === '.jpg' ? 'image/jpeg' : 'image/png';

  let url: string;
  if (env.blobReadWriteToken) {
    const blob = await put(`uploads/${filename}`, file.buffer, {
      access: 'public',
      token: env.blobReadWriteToken,
      contentType: mimeType,
      addRandomSuffix: false,
    });
    url = blob.url;
  } else if (env.isVercel) {
    throw new AppError(
      500,
      'VALIDATION_ERROR',
      'BLOB_READ_WRITE_TOKEN is not configured for image uploads',
    );
  } else {
    const uploadRoot = path.resolve(env.uploadDir);
    await fs.mkdir(uploadRoot, { recursive: true });
    const destination = path.join(uploadRoot, filename);
    await fs.writeFile(destination, file.buffer);
    url = `${env.publicUrl}/uploads/${filename}`;
  }

  await writeAuditLog(prisma, {
    userId: actor.id,
    action: 'UPLOAD_CREATED',
    entity: 'Upload',
    entityId: fileId,
    new: {
      filename,
      mimeType,
      size: file.buffer.length,
    },
    device: actor.device ?? null,
    ip: actor.ip ?? null,
  });

  return { url };
}
