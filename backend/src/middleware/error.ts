import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';

interface OpenApiValidationError extends Error {
  status?: number;
  errors?: Array<Record<string, unknown>>;
}

export function errorHandler(
  err: OpenApiValidationError,
  _req: Request,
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
    res.status(err.status).json({
      error: {
        code: err.status === 404 ? 'NOT_FOUND' : 'VALIDATION_ERROR',
        message: err.message,
        details: err.errors ?? [],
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
