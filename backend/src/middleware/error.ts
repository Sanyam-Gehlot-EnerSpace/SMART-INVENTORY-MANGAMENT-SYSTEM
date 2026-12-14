import { Prisma } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

interface OpenApiValidationError extends Error {
  status?: number;
  type?: string;
  errors?: Array<Record<string, unknown> | string>;
}

function mapStatusToErrorCode(status: number, req: Request): string {
  if (status === 401) {
    return 'UNAUTHENTICATED';
  }
  if (status === 403) {
    return req.authErrorCode ?? 'FORBIDDEN';
  }
  if (status === 404) {
    return 'NOT_FOUND';
  }
  if (status === 429) {
    return 'RATE_LIMITED';
  }
  return 'VALIDATION_ERROR';
}

function normalizeFieldPath(rawPath: unknown): string | undefined {
  if (typeof rawPath !== 'string' || rawPath.trim().length === 0) {
    return undefined;
  }
  const stripped = rawPath
    .replace(/^\/(body|query|params|headers)\/?/, '')
    .replace(/^\.(body|query|params|headers)\.?/, '')
    .replace(/\//g, '.')
    .replace(/^\.+|\.+$/g, '');
  return stripped.length > 0 ? stripped : undefined;
}

function normalizeDetails(
  errors: Array<Record<string, unknown> | string> | undefined,
): Array<Record<string, unknown>> {
  if (!Array.isArray(errors)) {
    return [];
  }
  return errors.map((entry) => {
    if (typeof entry !== 'object' || entry === null) {
      return { message: String(entry) };
    }
    const field =
      typeof entry.field === 'string' && entry.field.length > 0
        ? entry.field
        : normalizeFieldPath(entry.path);
    const message =
      typeof entry.message === 'string' && entry.message.length > 0
        ? entry.message
        : 'Invalid value';
    return field ? { field, message } : { message };
  });
}

export function errorHandler(
  err: OpenApiValidationError,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the 5 MB size limit'
        : 'Invalid file upload';
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message,
        details: [{ field: 'file', message }],
      },
    });
    return;
  }

  if (err instanceof SyntaxError && (err.status === 400 || err.type === 'entity.parse.failed')) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Malformed JSON request body',
        details: [{ field: 'body', message: 'Invalid JSON syntax' }],
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'INVALID_STATE',
          message: 'A record with this unique value already exists',
          details: [],
        },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found',
          details: [],
        },
      });
      return;
    }
    if (err.code === 'P2003' || err.code === 'P2023') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid reference or identifier',
          details: [],
        },
      });
      return;
    }
  }

  if (typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    const statusCode = err.status === 413 ? 400 : err.status;
    const message =
      err.status === 413
        ? 'Request payload exceeds maximum allowed size'
        : err.message || 'Validation failed';
    res.status(statusCode).json({
      error: {
        code: mapStatusToErrorCode(statusCode, req),
        message,
        details: normalizeDetails(err.errors),
      },
    });
    return;
  }

  logger.error(
    {
      errName: err.name,
      errMessage: err.message,
      method: req.method,
      path: req.originalUrl,
      userId: req.user?.id,
    },
    'Unhandled server error',
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      details: [],
    },
  });
}
