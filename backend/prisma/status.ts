import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

function maskDatabaseUrl(rawUrl: string | undefined): {
  masked: string;
  host: string;
  port: string;
  database: string;
} {
  if (!rawUrl) {
    return { masked: '<unset>', host: '-', port: '-', database: '-' };
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.password) {
      parsed.password = '***';
    }
    return {
      masked: parsed.toString(),
      host: parsed.hostname || 'localhost',
      port: parsed.port || '5432',
      database: parsed.pathname.replace(/^\//, '') || '-',
    };
  } catch {
    return {
      masked: rawUrl.replace(/:([^:@/\s]+)@/g, ':***@'),
      host: '-',
      port: '-',
      database: '-',
    };
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const info = maskDatabaseUrl(process.env.DATABASE_URL);
  console.log('=== Database Connection ===');
  console.log(`  URL      : ${info.masked}`);
  console.log(`  Host     : ${info.host}`);
  console.log(`  Port     : ${info.port}`);
  console.log(`  Database : ${info.database}`);

  try {
    const serverRows = await prisma.$queryRawUnsafe<
      Array<{ db: string; port: number | null; ver: string }>
    >('SELECT current_database() AS db, inet_server_port() AS port, version() AS ver');
    const srv = serverRows[0];
    console.log(`  Server   : ${srv?.ver?.split(',')[0] ?? 'PostgreSQL'} (db=${srv?.db}, port=${srv?.port ?? info.port})`);

    const __dirname = path.dirname(fileURLToPath(import.meta.url));
    const migrationsDir = path.resolve(__dirname, 'migrations');
    const localMigrations = fs.existsSync(migrationsDir)
      ? fs
          .readdirSync(migrationsDir, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort()
      : [];

    const appliedRows = await prisma.$queryRawUnsafe<
      Array<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>
    >('SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY started_at ASC');
    const appliedSet = new Set(
      appliedRows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name),
    );
    const pending = localMigrations.filter((m) => !appliedSet.has(m));
    const failed = appliedRows.filter((r) => !r.finished_at && !r.rolled_back_at);

    console.log('\n=== Migration State ===');
    console.log(`  Local migrations   : ${localMigrations.length}`);
    console.log(`  Applied migrations : ${appliedSet.size}`);
    console.log(`  Pending migrations : ${pending.length === 0 ? 'None (up to date)' : pending.join(', ')}`);
    if (failed.length > 0) {
      console.log(`  Failed migrations  : ${failed.map((f) => f.migration_name).join(', ')}`);
    }

    const [
      users,
      locations,
      bins,
      categories,
      brands,
      units,
      items,
      stockBalances,
      stockMovements,
      requests,
      transfers,
      notifications,
      auditLogs,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.location.count(),
      prisma.bin.count(),
      prisma.category.count(),
      prisma.brand.count(),
      prisma.unit.count(),
      prisma.item.count(),
      prisma.stockBalance.count(),
      prisma.stockMovement.count(),
      prisma.request.count(),
      prisma.transfer.count(),
      prisma.notification.count(),
      prisma.auditLog.count(),
    ]);

    console.log('\n=== Row Counts ===');
    const counts: Record<string, number> = {
      users,
      locations,
      bins,
      categories,
      brands,
      units,
      items,
      stock_balances: stockBalances,
      stock_movements: stockMovements,
      requests,
      transfers,
      notifications,
      audit_logs: auditLogs,
    };
    for (const [table, count] of Object.entries(counts)) {
      console.log(`  ${table.padEnd(16)} : ${count}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
