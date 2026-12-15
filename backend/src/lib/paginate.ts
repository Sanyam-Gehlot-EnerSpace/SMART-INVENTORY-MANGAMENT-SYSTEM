export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export const MAX_PAGE = 10_000;
export const MAX_LIMIT = 100;

export function parsePagination(query: Record<string, unknown>): PaginationParams {
  const rawPage = Number(query.page ?? 1);
  const rawLimit = Number(query.limit ?? 20);
  const page = Number.isFinite(rawPage) && rawPage >= 1
    ? Math.min(Math.floor(rawPage), MAX_PAGE)
    : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
      : 20;
  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}
