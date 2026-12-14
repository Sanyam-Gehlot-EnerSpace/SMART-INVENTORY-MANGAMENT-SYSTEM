import type { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
}

export function sendData<T>(res: Response, data: T, statusCode = 200): void {
  res.status(statusCode).json({ data });
}

export function sendList<T>(res: Response, data: T[], meta: PaginationMeta): void {
  res.status(200).json({ data, meta });
}
