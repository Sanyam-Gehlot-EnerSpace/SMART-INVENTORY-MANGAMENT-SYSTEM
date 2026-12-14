import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest, createIdempotencyKey } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type ApprovalRequest = components['schemas']['Request'];
export type RequestStatus = components['schemas']['RequestStatus'];
export type RequestType = components['schemas']['RequestType'];
export type DecideRequestInput =
  NonNullable<operations['decideRequest']['requestBody']>['content']['application/json'];

type ListRequestsResponse =
  operations['listRequests']['responses']['200']['content']['application/json'];
type DecideRequestResponse =
  operations['decideRequest']['responses']['200']['content']['application/json'];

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

export function useRequests(filters: {
  q?: string;
  status?: RequestStatus | '';
  type?: RequestType | '';
  page?: number;
}) {
  return useQuery({
    queryKey: ['requests', filters],
    queryFn: () =>
      apiRequest<ListRequestsResponse>(
        `/requests${buildQuery({
          page: filters.page ?? 1,
          limit: 50,
          q: filters.q,
          status: filters.status || undefined,
          type: filters.type || undefined,
        })}`,
      ),
  });
}

export function useDecideRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
      idempotencyKey,
    }: {
      id: string;
      input: DecideRequestInput;
      idempotencyKey?: string;
    }) =>
      apiRequest<DecideRequestResponse>(`/requests/${id}/decision`, {
        method: 'POST',
        idempotencyKey: idempotencyKey ?? createIdempotencyKey(),
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['requests'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['stock'] });
      void qc.invalidateQueries({ queryKey: ['movements'] });
    },
  });
}
