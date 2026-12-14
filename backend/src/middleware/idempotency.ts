import type { NextFunction, Request, Response } from 'express';

// Idempotency middleware placeholder — implemented in Milestone B3.
export function idempotency(_req: Request, _res: Response, next: NextFunction): void {
  next();
}
