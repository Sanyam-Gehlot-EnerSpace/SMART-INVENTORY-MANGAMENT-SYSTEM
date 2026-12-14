import type { NextFunction, Request, Response } from 'express';

// Permission middleware placeholder — implemented in Milestone B1.
export function requirePermission(_permission: string) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    next();
  };
}
