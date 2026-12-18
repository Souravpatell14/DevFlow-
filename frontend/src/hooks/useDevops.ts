import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import type { ProjectRole } from '@/types/project';

export interface DevopsOverviewResponse {
  userRole: ProjectRole;
  githubRepo: string | null;
  hasPat: boolean;
  hasWebhookSecret: boolean;
  webhookPath: string;
  deployWebhookPath: string;
  githubSyncError: string | null;
  repoSummary: {
    fullName: string;
    private: boolean;
    defaultBranch: string;
    htmlUrl: string;
    description: string | null;
  } | null;
  commits: Array<{
    sha: string;
    shortSha: string;
    message: string;
    author: string;
    url: string;
    committedAt: string;
  }>;
  pullRequests: Array<{
    number: number;
    title: string;
    state: string;
    merged: boolean;
    author: string;
    headBranch: string;
    htmlUrl: string;
    updatedAt: string;
  }>;
  workflowRuns: Array<{
    id: string;
    githubRunId: string;
    workflowName: string;
    branch: string;
    event: string;
    status: string;
    conclusion: string | null;
    actor: string;
    htmlUrl: string;
    failureExcerpt: string | null;
    startedAt: string | null;
    completedAt: string | null;
  }>;
  deployments: Array<{
    id: string;
    environment: string;
    commitSha: string;
    versionTag: string | null;
    status: string;
    deployer: string;
    deployedAt: string;
  }>;
  links: Array<{
    id: string;
    entityType: 'task' | 'bug';
    entityId: string;
    linkType: 'commit' | 'pr';
    externalRef: string;
    title: string;
    url: string;
    author: string;
    createdAt: string;
  }>;
}

export function useProjectDevops(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-devops', projectId],
    queryFn: () => apiGet<DevopsOverviewResponse>(`/api/v1/projects/${projectId}/devops`),
    enabled: Boolean(projectId),
    staleTime: 20_000,
  });
}

export function useConnectGithub(projectId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { githubRepo: string; githubToken?: string; webhookSecret?: string }) =>
      apiPost<{
        connected: boolean;
        githubRepo: string;
        webhookPath: string;
        deployWebhookPath: string;
        webhookSecret: string;
      }>(`/api/v1/projects/${projectId}/devops/connect`, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-devops', projectId] }),
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useDisconnectGithub(projectId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete(`/api/v1/projects/${projectId}/devops/disconnect`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-devops', projectId] }),
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
      ]);
    },
  });
}
