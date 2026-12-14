import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../app.js';
import { env } from '../../config/env.js';
import { prisma } from '../../lib/db.js';
import { MAX_UPLOAD_BYTES } from './service.js';

// Minimal valid 1x1 PNG & JPEG magic-byte buffers for upload validation tests.
const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);

describe('Uploads module (/api/v1/uploads)', () => {
  let staffToken = '';
  const createdFiles: string[] = [];

  beforeAll(async () => {
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'staff@smartinventory.local', password: 'Staff@1234' });
    staffToken = login.body.data.accessToken as string;
  });

  afterAll(async () => {
    for (const filename of createdFiles) {
      await fs.rm(path.join(path.resolve(env.uploadDir), filename), { force: true });
    }
    await prisma.$disconnect();
  });

  it('uploads PNG/JPEG with random filename, writes audit log, and serves publicly without auth', async () => {
    const res = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${staffToken}`)
      .attach('file', VALID_PNG, { filename: 'evidence.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    const url = res.body.data.url as string;
    expect(url.startsWith(`${env.publicUrl}/uploads/`)).toBe(true);
    const filename = path.basename(url);
    expect(filename).not.toBe('evidence.png');
    expect(filename.endsWith('.png')).toBe(true);
    createdFiles.push(filename);

    const staticRes = await request(app).get(`/uploads/${filename}`);
    expect(staticRes.status).toBe(200);
    expect(staticRes.headers['x-content-type-options']).toBe('nosniff');

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'UPLOAD_CREATED', entity: 'Upload', entityId: path.parse(filename).name },
    });
    expect(audit).not.toBeNull();

    const jpgRes = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${staffToken}`)
      .attach('file', VALID_JPEG, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(jpgRes.status).toBe(201);
    createdFiles.push(path.basename(jpgRes.body.data.url as string));
  });

  it('rejects non-image files and files exceeding 5 MB', async () => {
    const badType = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${staffToken}`)
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'payload.txt',
        contentType: 'text/plain',
      });
    expect(badType.status).toBe(400);
    expect(badType.body.error.code).toBe('VALIDATION_ERROR');

    const tooLarge = Buffer.concat([VALID_PNG, Buffer.alloc(MAX_UPLOAD_BYTES)]);
    const overLimit = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${staffToken}`)
      .attach('file', tooLarge, { filename: 'huge.png', contentType: 'image/png' });
    expect(overLimit.status).toBe(400);
    expect(overLimit.body.error.code).toBe('VALIDATION_ERROR');
  });
});
