import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type DashboardSummary = components['schemas']['DashboardSummary'];

type DashboardSummaryResponse =
  operations['getDashboardSummary']['responses']['200']['content']['application/json'];

export function useDashboardSummary(locationId?: string) {
  const qs = locationId ? `?locationId=${encodeURIComponent(locationId)}` : '';
  return useQuery({
    queryKey: ['dashboard', locationId ?? 'all'],
    queryFn: () =>
      apiRequest<DashboardSummaryResponse>(`/dashboard/summary${qs}`),
  });
}
