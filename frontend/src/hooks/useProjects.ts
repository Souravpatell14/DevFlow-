import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';
import type { KanbanStatus, ProjectStatus, TaskPriority } from '@/types/dashboard';
import type {
  ProjectListItem,
  ProjectMemberItem,
  ProjectMilestoneItem,
  ProjectOverviewResponse,
  ProjectRole,
  TaskDetailResponse,
  TaskListItem,
} from '@/types/project';

export function useProjects(filters?: { status?: string; q?: string }) {
  const params = new URLSearchParams();
  if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
  if (filters?.q?.trim()) params.set('q', filters.q.trim());
  const qs = params.toString();

  return useQuery({
    queryKey: ['projects', qs],
    queryFn: async () => {
      const res = await apiGet<{ projects: ProjectListItem[] }>(
        `/api/v1/projects${qs ? `?${qs}` : ''}`
      );
      return res.projects;
    },
    staleTime: 20_000,
  });
}

export function useProjectOverview(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project', projectId],
    queryFn: () => apiGet<ProjectOverviewResponse>(`/api/v1/projects/${projectId}`),
    enabled: Boolean(projectId),
    staleTime: 20_000,
  });
}

export function useProjectMembers(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () =>
      apiGet<{ userRole: ProjectRole; members: ProjectMemberItem[] }>(
        `/api/v1/projects/${projectId}/members`
      ),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

export function useProjectMilestones(projectId: string | undefined) {
  return useQuery({
    queryKey: ['project-milestones', projectId],
    queryFn: async () => {
      const res = await apiGet<{ milestones: ProjectMilestoneItem[] }>(
        `/api/v1/projects/${projectId}/milestones`
      );
      return res.milestones;
    },
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

export function useProjectTasks(
  projectId: string | undefined,
  filters?: {
    priority?: string;
    assigneeId?: string;
    milestoneId?: string;
    label?: string;
    q?: string;
  }
) {
  const params = new URLSearchParams();
  if (filters?.priority) params.set('priority', filters.priority);
  if (filters?.assigneeId) params.set('assigneeId', filters.assigneeId);
  if (filters?.milestoneId) params.set('milestoneId', filters.milestoneId);
  if (filters?.label) params.set('label', filters.label);
  if (filters?.q?.trim()) params.set('q', filters.q.trim());
  const qs = params.toString();

  return useQuery({
    queryKey: ['project-tasks', projectId, qs],
    queryFn: () =>
      apiGet<{ userRole: ProjectRole; tasks: TaskListItem[] }>(
        `/api/v1/projects/${projectId}/tasks${qs ? `?${qs}` : ''}`
      ),
    enabled: Boolean(projectId),
    staleTime: 15_000,
  });
}

export function useTaskDetail(taskId: string | null) {
  return useQuery({
    queryKey: ['task-detail', taskId],
    queryFn: () => apiGet<TaskDetailResponse>(`/api/v1/tasks/${taskId}`),
    enabled: Boolean(taskId),
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name: string;
      key: string;
      description?: string;
      techStack?: string[];
      status?: ProjectStatus;
    }) => apiPost<{ project: ProjectListItem }>('/api/v1/projects', input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useUpdateProject(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      name?: string;
      description?: string;
      techStack?: string[];
      status?: ProjectStatus;
    }) => apiPatch(`/api/v1/projects/${projectId}`, input),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useDeleteProject(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiDelete(`/api/v1/projects/${projectId}`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectId,
      ...body
    }: {
      projectId: string;
      title: string;
      description?: string;
      status?: KanbanStatus;
      priority?: TaskPriority;
      labels?: string[];
      assigneeId?: string | null;
      milestoneId?: string | null;
      dueDate?: string | null;
    }) => apiPost<{ task: { id: string; issueKey: string } }>(`/api/v1/projects/${projectId}/tasks`, body),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-tasks', vars.projectId] }),
        qc.invalidateQueries({ queryKey: ['project', vars.projectId] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      taskId,
      ...body
    }: {
      taskId: string;
      title?: string;
      description?: string;
      status?: KanbanStatus;
      priority?: TaskPriority;
      labels?: string[];
      assigneeId?: string | null;
      milestoneId?: string | null;
      dueDate?: string | null;
      position?: number;
    }) => apiPatch(`/api/v1/tasks/${taskId}`, body),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['task-detail', vars.taskId] }),
        qc.invalidateQueries({ queryKey: ['project-tasks'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (taskId: string) => apiDelete(`/api/v1/tasks/${taskId}`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project-tasks'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    },
  });
}
