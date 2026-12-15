import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../../api/client';
import type { components, operations } from '../../api/schema';

export type Notification = components['schemas']['Notification'];
export type NotificationType = Notification['type'];

type ListNotificationsResponse =
  operations['listNotifications']['responses']['200']['content']['application/json'];
type MarkReadResponse =
  operations['markNotificationRead']['responses']['200']['content']['application/json'];

export const ALERTS_POLL_INTERVAL_MS = 30_000;

export function useNotifications(unreadOnly?: boolean) {
  const params = new URLSearchParams({ limit: '50' });
  if (unreadOnly) params.set('unread', 'true');

  return useQuery({
    queryKey: ['notifications', Boolean(unreadOnly)],
    queryFn: () =>
      apiRequest<ListNotificationsResponse>(`/notifications?${params.toString()}`),
    refetchInterval: ALERTS_POLL_INTERVAL_MS,
    refetchOnWindowFocus: true,
  });
}

export function useUnreadNotifications(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'unread-poll'],
    queryFn: () =>
      apiRequest<ListNotificationsResponse>('/notifications?unread=true&limit=20'),
    enabled,
    refetchInterval: ALERTS_POLL_INTERVAL_MS,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<MarkReadResponse>(`/notifications/${id}/read`, {
        method: 'POST',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}
