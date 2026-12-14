import type { NextFunction, Request, Response } from 'express';

// Location scope middleware placeholder — implemented in Milestone B1.
export function requireLocationScope(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
