import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import type { HealthResponse } from '@/types/health';

export function useHealthCheck() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: () => apiGet<HealthResponse>('/api/v1/health'),
    retry: 2,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
}
