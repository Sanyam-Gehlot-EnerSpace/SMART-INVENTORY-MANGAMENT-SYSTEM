import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';
import type { AuthUser } from '../lib/types.js';

export interface LocationScopeOptions {
  param?: string;
  body?: string;
  query?: string;
  required?: boolean;
}

export function getAllowedLocationIds(user: AuthUser): string[] | null {
  if (user.role === 'ADMIN') {
    return null;
  }
  return user.locationIds;
}

export function assertLocationAccess(user: AuthUser, locationId: string): void {
  if (user.role === 'ADMIN') {
    return;
  }
  if (!user.locationIds.includes(locationId)) {
    throw new AppError(
      403,
      'LOCATION_FORBIDDEN',
      'You do not have access to this location',
    );
  }
}

function extractLocationId(req: Request, options: LocationScopeOptions): string | undefined {
  const hasExplicitSource = Boolean(options.param || options.body || options.query);
  const bodyObj =
    typeof req.body === 'object' && req.body !== null
      ? (req.body as Record<string, unknown>)
      : undefined;

  if (hasExplicitSource) {
    const fromParam = options.param ? req.params?.[options.param] : undefined;
    if (typeof fromParam === 'string' && fromParam.length > 0) {
      return fromParam;
    }
    const fromBody = options.body ? bodyObj?.[options.body] : undefined;
    if (typeof fromBody === 'string' && fromBody.length > 0) {
      return fromBody;
    }
    const fromQuery = options.query ? req.query?.[options.query] : undefined;
    if (typeof fromQuery === 'string' && fromQuery.length > 0) {
      return fromQuery;
    }
    return undefined;
  }

  const fromParam = req.params?.locationId ?? req.params?.id;
  if (typeof fromParam === 'string' && fromParam.length > 0) {
    return fromParam;
  }
  const fromBody = bodyObj?.locationId;
  if (typeof fromBody === 'string' && fromBody.length > 0) {
    return fromBody;
  }
  const fromQuery = req.query?.locationId;
  if (typeof fromQuery === 'string' && fromQuery.length > 0) {
    return fromQuery;
  }

  return undefined;
}

export function requireLocationScope(options: LocationScopeOptions = {}): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid access token'));
      return;
    }
    if (req.user.role === 'ADMIN') {
      next();
      return;
    }

    const locationId = extractLocationId(req, options);
    if (!locationId) {
      if (options.required) {
        next(new AppError(403, 'LOCATION_FORBIDDEN', 'Location access is required'));
        return;
      }
      next();
      return;
    }

    try {
      assertLocationAccess(req.user, locationId);
      next();
    } catch (err) {
      next(err);
    }
  };
}
