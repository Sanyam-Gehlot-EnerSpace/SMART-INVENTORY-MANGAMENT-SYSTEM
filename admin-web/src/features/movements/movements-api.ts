import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, createIdempotencyKey } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type Movement = components['schemas']['Movement'];
export type MovementType = components['schemas']['MovementType'];
export type StockInInput =
  NonNullable<operations['postStockIn']['requestBody']>['content']['application/json'];
export type StockOutInput =
  NonNullable<operations['postStockOut']['requestBody']>['content']['application/json'];
export type StockAdjustmentInput =
  NonNullable<operations['postStockAdjustment']['requestBody']>['content']['application/json'];
export type BinMoveInput =
  NonNullable<operations['postBinMove']['requestBody']>['content']['application/json'];

type ListMovementsResponse =
  operations['listMovements']['responses']['200']['content']['application/json'];
type StockInResponse =
  operations['postStockIn']['responses']['201']['content']['application/json'];
type StockOutResponse =
  operations['postStockOut']['responses']['201']['content']['application/json'];
type StockAdjustmentResponse =
  operations['postStockAdjustment']['responses']['201']['content']['application/json'];
type BinMoveResponse =
  operations['postBinMove']['responses']['201']['content']['application/json'];
type ReverseMovementResponse =
  operations['reverseMovement']['responses']['201']['content']['application/json'];

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      search.set(k, String(v));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function useMovements(filters: {
  q?: string;
  locationId?: string;
  type?: MovementType | '';
  from?: string;
  to?: string;
  page?: number;
}) {
  return useQuery({
    queryKey: ['movements', filters],
    queryFn: () =>
      apiRequest<ListMovementsResponse>(
        `/stock/movements${buildQuery({
          page: filters.page ?? 1,
          limit: 50,
          q: filters.q,
          locationId: filters.locationId,
          type: filters.type || undefined,
          from: filters.from,
          to: filters.to,
        })}`,
      ),
  });
}

function invalidateStockQueries(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['movements'] });
  void qc.invalidateQueries({ queryKey: ['stock'] });
  void qc.invalidateQueries({ queryKey: ['items'] });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
}

export function usePostStockIn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: StockInInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<StockInResponse>('/stock/in', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateStockQueries(qc),
  });
}

export function usePostStockOut() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: StockOutInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<StockOutResponse>('/stock/out', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateStockQueries(qc),
  });
}

export function usePostStockAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: StockAdjustmentInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<StockAdjustmentResponse>('/stock/adjustments', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateStockQueries(qc),
  });
}

export function usePostBinMove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: BinMoveInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<BinMoveResponse>('/stock/bin-moves', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateStockQueries(qc),
  });
}

export function useReverseMovement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      note,
      idempotencyKey,
    }: {
      id: string;
      note: string;
      idempotencyKey?: string;
    }) =>
      apiRequest<ReverseMovementResponse>(`/stock/movements/${id}/reverse`, {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify({ note }),
      }),
    onSuccess: () => invalidateStockQueries(qc),
  });
}
