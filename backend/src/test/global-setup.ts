import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');

export async function setup(): Promise<void> {
  dotenv.config({ path: path.join(backendDir, '.env') });
  if (!process.env.DATABASE_URL) {
    return;
  }

  execSync('npx prisma migrate deploy', {
    cwd: backendDir,
    stdio: 'inherit',
    env: process.env,
  });

  execSync('npx tsx prisma/seed.ts', {
    cwd: backendDir,
    stdio: 'inherit',
    env: process.env,
  });
}
