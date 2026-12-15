import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type SystemSettings = components['schemas']['Settings'];
export type ReasonCode = components['schemas']['ReasonCode'];

type SettingsResponse =
  operations['getSettings']['responses']['200']['content']['application/json'];

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => apiRequest<SettingsResponse>('/settings'),
    staleTime: 5 * 60_000,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SystemSettings) =>
      apiRequest<SettingsResponse>('/settings', {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['settings'] }),
  });
}
