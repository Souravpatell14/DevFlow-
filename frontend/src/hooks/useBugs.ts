import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import type {
  BugDetailResponse,
  BugSeverity,
  BugStatus,
  ProjectBugsResponse,
} from '@/types/bug';

export function useProjectBugs(
  projectId: string | undefined,
  filters?: {
    severity?: string;
    status?: string;
    assigneeId?: string;
    milestoneId?: string;
    q?: string;
  }
) {
  const params = new URLSearchParams();
  if (filters?.severity) params.set('severity', filters.severity);
  if (filters?.status) params.set('status', filters.status);
  if (filters?.assigneeId) params.set('assigneeId', filters.assigneeId);
  if (filters?.milestoneId) params.set('milestoneId', filters.milestoneId);
  if (filters?.q?.trim()) params.set('q', filters.q.trim());
  const qs = params.toString();

  return useQuery({
    queryKey: ['project-bugs', projectId, qs],
    queryFn: () =>
      apiGet<ProjectBugsResponse>(`/api/v1/projects/${projectId}/bugs${qs ? `?${qs}` : ''}`),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useBugDetail(bugId: string | null) {
  return useQuery({
    queryKey: ['bug-detail', bugId],
    queryFn: () => apiGet<BugDetailResponse>(`/api/v1/bugs/${bugId}`),
    enabled: Boolean(bugId),
    staleTime: 10_000,
  });
}

export function useCreateBug() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      ...body
    }: {
      projectId: string;
      title: string;
      severity?: BugSeverity;
      status?: BugStatus;
      stepsToReproduce?: string;
      expectedBehavior?: string;
      actualBehavior?: string;
      environment?: string;
      stackTrace?: string;
      assigneeId?: string | null;
      milestoneId?: string | null;
      dueDate?: string | null;
    }) => apiPost<{ bug: { id: string; issueKey: string } }>(`/api/v1/projects/${projectId}/bugs`, body),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-bugs', vars.projectId] }),
        qc.invalidateQueries({ queryKey: ['project', vars.projectId] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useUpdateBug() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bugId,
      ...body
    }: {
      bugId: string;
      title?: string;
      severity?: BugSeverity;
      status?: BugStatus;
      stepsToReproduce?: string;
      expectedBehavior?: string;
      actualBehavior?: string;
      environment?: string;
      stackTrace?: string;
      resolutionNotes?: string;
      assigneeId?: string | null;
      milestoneId?: string | null;
      dueDate?: string | null;
    }) => apiPatch(`/api/v1/bugs/${bugId}`, body),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['bug-detail', vars.bugId] }),
        qc.invalidateQueries({ queryKey: ['project-bugs'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useDeleteBug() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bugId: string) => apiDelete(`/api/v1/bugs/${bugId}`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-bugs'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}
