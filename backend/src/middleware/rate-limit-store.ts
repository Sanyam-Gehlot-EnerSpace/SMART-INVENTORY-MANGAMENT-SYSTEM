import crypto from 'node:crypto';
import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';
import { prisma } from '../lib/db.js';

export class PostgresRateLimitStore implements Store {
  private windowMs = 60_000;
  private readonly namespace: string;

  constructor(namespace: string) {
    // Isolate test runs so vitest workers or sequential suites do not trip shared limits unless desired.
    this.namespace =
      process.env.NODE_ENV === 'test'
        ? `${namespace}:${crypto.randomUUID()}:`
        : `${namespace}:`;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private scopedKey(key: string): string {
    return `${this.namespace}${key}`;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    const dbKey = this.scopedKey(key);
    const nextReset = new Date(Date.now() + this.windowMs);

    const rows = await prisma.$queryRaw<Array<{ hits: number; reset_at: Date }>>`
      INSERT INTO "rate_limit_buckets" ("key", "hits", "reset_at")
      VALUES (${dbKey}, 1, ${nextReset})
      ON CONFLICT ("key") DO UPDATE
        SET "hits" = CASE
              WHEN "rate_limit_buckets"."reset_at" <= NOW() THEN 1
              ELSE "rate_limit_buckets"."hits" + 1
            END,
            "reset_at" = CASE
              WHEN "rate_limit_buckets"."reset_at" <= NOW() THEN ${nextReset}
              ELSE "rate_limit_buckets"."reset_at"
            END
      RETURNING "hits", "reset_at"
    `;

    const row = rows[0]!;
    return {
      totalHits: Number(row.hits),
      resetTime: new Date(row.reset_at),
    };
  }

  async decrement(key: string): Promise<void> {
    const dbKey = this.scopedKey(key);
    await prisma.$executeRaw`
      UPDATE "rate_limit_buckets"
      SET "hits" = GREATEST(0, "hits" - 1)
      WHERE "key" = ${dbKey}
    `;
  }

  async resetKey(key: string): Promise<void> {
    const dbKey = this.scopedKey(key);
    await prisma.$executeRaw`
      DELETE FROM "rate_limit_buckets" WHERE "key" = ${dbKey}
    `;
  }
}
