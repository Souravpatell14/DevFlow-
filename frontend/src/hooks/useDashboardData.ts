import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';
import type { DashboardMockData } from '@/types/dashboard';

export interface DashboardApiResponse {
  dataSource: 'database';
  modulesReady: boolean;
  user: {
    id: string;
    name: string;
    username: string;
  };
  summary: DashboardMockData['summary'];
  projects: DashboardMockData['projects'];
  taskDistribution: DashboardMockData['taskDistribution'];
  myTasks: DashboardMockData['myTasks'];
  recentActivity: DashboardMockData['recentActivity'];
  upcomingDeadlines: DashboardMockData['upcomingDeadlines'];
}

export interface DashboardQueryResult {
  data: DashboardMockData;
  dataSource: 'database';
}

export function useDashboardData() {
  return useQuery<DashboardQueryResult>({
    queryKey: ['dashboard', 'summary'],
    queryFn: async () => {
      const response = await apiGet<DashboardApiResponse>('/api/v1/dashboard');
      return {
        data: {
          userName: response.user.name,
          summary: response.summary,
          projects: response.projects,
          taskDistribution: response.taskDistribution,
          myTasks: response.myTasks,
          recentActivity: response.recentActivity,
          upcomingDeadlines: response.upcomingDeadlines,
        },
        dataSource: response.dataSource,
      };
    },
    retry: 1,
    staleTime: 30_000,
  });
}
