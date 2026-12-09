import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { AppNotification } from '../types/acc';

export const notificationsService = {
  list: () => apiFetch<{ notifications: AppNotification[] }>('/api/notifications'),
  markRead: (id: string) =>
    apiFetch<{ notification: AppNotification }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' }
    ),
  markAllRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),
  remove: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/notifications/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export function useNotificationsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await notificationsService.list()).notifications,
    enabled,
    refetchInterval: enabled ? 20000 : false,
  });
}

export function useNotificationActions() {
  const qc = useQueryClient();

  const markRead = useMutation({
    mutationFn: notificationsService.markRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: notificationsService.markAllRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const remove = useMutation({
    mutationFn: notificationsService.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  return { markRead, markAllRead, remove };
}
