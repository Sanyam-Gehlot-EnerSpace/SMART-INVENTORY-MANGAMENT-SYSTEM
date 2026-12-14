import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';
import type { AuthUser, BooleanPermissionKey } from '../lib/types.js';

export function hasPermission(user: AuthUser, permission: BooleanPermissionKey): boolean {
  if (user.role === 'ADMIN') {
    return true;
  }
  return Boolean(user.permissions[permission]);
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token'));
    return;
  }
  if (req.user.role !== 'ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Admin access is required'));
    return;
  }
  next();
}

export function requirePermission(permission: BooleanPermissionKey): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token'));
      return;
    }
    if (!hasPermission(req.user, permission)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
      return;
    }
    next();
  };
}
