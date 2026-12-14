import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/db.js';
import { AppError } from '../lib/errors.js';

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const entry = record[key];
      if (entry !== undefined) {
        sorted[key] = canonicalize(entry);
      }
    }
    return sorted;
  }
  return value;
}

export function computeRequestHash(req: Request): string {
  const payload = canonicalize({
    method: req.method,
    path: `${req.baseUrl}${req.path}`,
    params: req.params ?? {},
    body: req.body ?? {},
  });
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export async function idempotency(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const key = req.header('Idempotency-Key')?.trim();
    if (!key) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Idempotency-Key header is required'));
      return;
    }

    if (!req.user) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token'));
      return;
    }

    const requestHash = computeRequestHash(req);
    req.idempotency = { key, requestHash };

    const existing = await prisma.idempotencyKey.findUnique({
      where: {
        userId_key: {
          userId: req.user.id,
          key,
        },
      },
    });

    if (existing) {
      if (existing.requestHash !== requestHash) {
        next(
          new AppError(
            409,
            'INVALID_STATE',
            'Idempotency-Key already used with a different request payload',
          ),
        );
        return;
      }
      res.status(existing.statusCode).json(existing.response);
      return;
    }

    next();
  } catch (err) {
    next(err);
  }
}

export async function executeIdempotent<T>(params: {
  userId: string;
  key: string;
  requestHash: string;
  fn: (tx: Prisma.TransactionClient) => Promise<{ statusCode: number; body: T }>;
}): Promise<{ statusCode: number; body: T }> {
  return prisma.$transaction(async (tx) => {
    const lockKey = `${params.userId}:${params.key}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const existing = await tx.idempotencyKey.findUnique({
      where: {
        userId_key: {
          userId: params.userId,
          key: params.key,
        },
      },
    });

    if (existing) {
      if (existing.requestHash !== params.requestHash) {
        throw new AppError(
          409,
          'INVALID_STATE',
          'Idempotency-Key already used with a different request payload',
        );
      }
      return {
        statusCode: existing.statusCode,
        body: existing.response as T,
      };
    }

    const result = await params.fn(tx);

    await tx.idempotencyKey.create({
      data: {
        userId: params.userId,
        key: params.key,
        requestHash: params.requestHash,
        statusCode: result.statusCode,
        response: result.body as Prisma.InputJsonValue,
      },
    });

    return result;
  });
}
