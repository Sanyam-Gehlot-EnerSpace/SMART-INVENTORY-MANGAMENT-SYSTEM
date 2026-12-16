import dotenv from 'dotenv';

dotenv.config();

if (process.env.DATABASE_URL && !process.env.DIRECT_URL) {
  process.env.DIRECT_URL = process.env.DATABASE_URL;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const port = Number(process.env.PORT ?? 4000);
const rawJwtSecret = process.env.JWT_SECRET?.trim();
const WEAK_SECRETS = new Set([
  'replace-with-a-long-random-secret',
  'dev-secret-change-me',
  'ci-test-secret',
  'secret',
  'changeme',
]);

if (nodeEnv === 'production' && (!rawJwtSecret || WEAK_SECRETS.has(rawJwtSecret) || rawJwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must be a strong random secret (>= 32 chars) in production');
}

export const env = {
  nodeEnv,
  port,
  isVercel: process.env.VERCEL === '1',
  databaseUrl: process.env.DATABASE_URL ?? '',
  directUrl: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  jwtSecret: rawJwtSecret || 'dev-secret-change-me',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  blobReadWriteToken: process.env.BLOB_READ_WRITE_TOKEN?.trim() || '',
  publicUrl: (process.env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/+$/, ''),
  companyTimezone: process.env.COMPANY_TIMEZONE?.trim() || 'UTC',
};
