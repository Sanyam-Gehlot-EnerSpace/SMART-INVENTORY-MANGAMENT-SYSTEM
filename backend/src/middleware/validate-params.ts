import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';
import { isUuid } from '../lib/validators.js';

export function requireUuidParams(...paramNames: string[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    for (const name of paramNames) {
      const value = req.params[name];
      if (value !== undefined && !isUuid(value)) {
        next(
          new AppError(400, 'VALIDATION_ERROR', `Invalid ${name} parameter`, [
            { field: name, message: 'Must be a valid UUID' },
          ]),
        );
        return;
      }
    }
    next();
  };
}

export function uuidParamHandler(paramName: string) {
  return (
    _req: Request,
    _res: Response,
    next: NextFunction,
    value: string,
  ): void => {
    if (!isUuid(value)) {
      next(
        new AppError(400, 'VALIDATION_ERROR', `Invalid ${paramName} parameter`, [
          { field: paramName, message: 'Must be a valid UUID' },
        ]),
      );
      return;
    }
    next();
  };
}
