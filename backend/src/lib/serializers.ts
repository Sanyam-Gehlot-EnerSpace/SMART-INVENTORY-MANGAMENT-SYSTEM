import { Prisma } from '@prisma/client';

export type StockHealth = 'HEALTHY' | 'LOW' | 'OUT';

export function decimalToQty(value: Prisma.Decimal | number | string): number {
  if (typeof value === 'number') {
    return Number(value.toFixed(3));
  }
  return Number(Number(value.toString()).toFixed(3));
}

export function decimalToMoney(value: Prisma.Decimal | number | string): string {
  return Number(value.toString()).toFixed(2);
}

export function computeStockHealth(available: number, reorderLevel?: number): StockHealth {
  if (available <= 0) {
    return 'OUT';
  }
  if (reorderLevel !== undefined && available <= reorderLevel) {
    return 'LOW';
  }
  return 'HEALTHY';
}

export function isPrismaUniqueConstraintError(
  err: unknown,
): err is Prisma.PrismaClientKnownRequestError & { meta?: { target?: string[] } } {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}
