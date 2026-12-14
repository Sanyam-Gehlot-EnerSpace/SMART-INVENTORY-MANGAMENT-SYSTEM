import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV ?? 'development';
const port = Number(process.env.PORT ?? 4000);
const rawJwtSecret = process.env.JWT_SECRET?.trim();

if (nodeEnv === 'production' && (!rawJwtSecret || rawJwtSecret === 'replace-with-a-long-random-secret')) {
  throw new Error('JWT_SECRET environment variable must be configured in production');
}

export const env = {
  nodeEnv,
  port,
  databaseUrl: process.env.DATABASE_URL ?? '',
  jwtSecret: rawJwtSecret || 'dev-secret-change-me',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
  refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  publicUrl: (process.env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/+$/, ''),
  companyTimezone: process.env.COMPANY_TIMEZONE?.trim() || 'UTC',
};
