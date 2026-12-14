import type { NextFunction, Request, Response } from 'express';

// Auth middleware placeholder — implemented in Milestone B1.
export function authenticate(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
