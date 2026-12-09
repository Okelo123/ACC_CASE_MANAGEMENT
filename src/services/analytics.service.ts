import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { AnalyticsResponse } from '../types/acc';

export const analyticsService = {
  getAnalytics: () => apiFetch<AnalyticsResponse>('/api/analytics'),
};

export function useAnalyticsQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['analytics'],
    queryFn: analyticsService.getAnalytics,
    enabled,
  });
}
