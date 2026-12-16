import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, createIdempotencyKey } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type Transfer = components['schemas']['Transfer'];
export type TransferStatus = components['schemas']['TransferStatus'];
export type TransferLine = components['schemas']['TransferLine'];

export type CreateTransferInput =
  NonNullable<operations['createTransfer']['requestBody']>['content']['application/json'];
export type DecideTransferInput =
  NonNullable<operations['decideTransfer']['requestBody']>['content']['application/json'];
export type ReceiveTransferInput =
  NonNullable<operations['receiveTransfer']['requestBody']>['content']['application/json'];
export type ResolveTransferInput =
  NonNullable<operations['resolveTransfer']['requestBody']>['content']['application/json'];

type ListTransfersResponse =
  operations['listTransfers']['responses']['200']['content']['application/json'];
type TransferResponse =
  operations['getTransfer']['responses']['200']['content']['application/json'];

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

export function useTransfers(filters: {
  q?: string;
  status?: TransferStatus | '';
  direction?: 'in' | 'out' | '';
  locationId?: string;
  page?: number;
}) {
  return useQuery({
    queryKey: ['transfers', filters],
    queryFn: () =>
      apiRequest<ListTransfersResponse>(
        `/transfers${buildQuery({
          page: filters.page ?? 1,
          limit: 50,
          q: filters.q,
          status: filters.status || undefined,
          direction: filters.direction || undefined,
          locationId: filters.locationId,
        })}`,
      ),
  });
}

function invalidateTransferQueries(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['transfers'] });
  void qc.invalidateQueries({ queryKey: ['stock'] });
  void qc.invalidateQueries({ queryKey: ['movements'] });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
  void qc.invalidateQueries({ queryKey: ['notifications'] });
}

export function useCreateTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateTransferInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<TransferResponse>('/transfers', {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateTransferQueries(qc),
  });
}

export function useDecideTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
      idempotencyKey,
    }: {
      id: string;
      input: DecideTransferInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<TransferResponse>(`/transfers/${id}/decision`, {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateTransferQueries(qc),
  });
}

export function useReceiveTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
      idempotencyKey,
    }: {
      id: string;
      input: ReceiveTransferInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<TransferResponse>(`/transfers/${id}/receive`, {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateTransferQueries(qc),
  });
}

export function useResolveTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
      idempotencyKey,
    }: {
      id: string;
      input: ResolveTransferInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<TransferResponse>(`/transfers/${id}/resolve`, {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateTransferQueries(qc),
  });
}
