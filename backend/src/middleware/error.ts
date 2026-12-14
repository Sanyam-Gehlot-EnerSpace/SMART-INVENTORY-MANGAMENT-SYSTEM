import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';

interface OpenApiValidationError extends Error {
  status?: number;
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
  return 'VALIDATION_ERROR';
}

function normalizeDetails(
  errors: Array<Record<string, unknown> | string> | undefined,
): Array<Record<string, unknown>> {
  if (!Array.isArray(errors)) {
    return [];
  }
  return errors.map((entry) =>
    typeof entry === 'object' && entry !== null ? entry : { message: String(entry) },
  );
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

  if (typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
    const statusCode = err.status === 413 ? 400 : err.status;
    res.status(statusCode).json({
      error: {
        code: mapStatusToErrorCode(statusCode, req),
        message: err.message,
        details: normalizeDetails(err.errors),
      },
    });
    return;
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
      details: [],
    },
  });
}
