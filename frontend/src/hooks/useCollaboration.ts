import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api';

export interface NotificationItem {
  id: string;
  projectId: string | null;
  type: string;
  title: string;
  linkPath: string;
  isRead: boolean;
  createdAt: string;
}

export interface ProjectInviteItem {
  id: string;
  email: string | null;
  role: 'Admin' | 'Member' | 'Viewer';
  status: 'pending' | 'accepted' | 'expired';
  createdByUsername?: string;
  expiresAt: string;
  acceptedAt?: string | null;
  createdAt: string;
}

export function useNotifications(unreadOnly = false) {
  return useQuery({
    queryKey: ['notifications', unreadOnly ? 'unread' : 'all'],
    queryFn: () =>
      apiGet<{ unreadCount: number; notifications: NotificationItem[] }>(
        `/api/v1/notifications${unreadOnly ? '?unreadOnly=true' : ''}`
      ),
    staleTime: 15_000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      apiPatch(`/api/v1/notifications/${notificationId}/read`, {}),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost('/api/v1/notifications/read-all'),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useProjectInvites(projectId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['project-invites', projectId],
    queryFn: async () => {
      const res = await apiGet<{ invites: ProjectInviteItem[] }>(
        `/api/v1/projects/${projectId}/invites`
      );
      return res.invites;
    },
    enabled: Boolean(projectId) && enabled,
    staleTime: 15_000,
  });
}

export function useCreateProjectInvite(projectId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      email?: string | null;
      role: 'Admin' | 'Member' | 'Viewer';
      expiresInDays?: number;
    }) =>
      apiPost<{ invite: ProjectInviteItem; invitePath: string }>(
        `/api/v1/projects/${projectId}/invites`,
        input
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['project-invites', projectId] });
    },
  });
}

export function useRevokeProjectInvite(projectId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (inviteId: string) => apiDelete(`/api/v1/invites/id/${inviteId}`),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['project-invites', projectId] });
    },
  });
}

export function useRealtimeEvents(enabled: boolean): { connected: boolean } {
  const qc = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') {
      return;
    }

    const source = new EventSource('/api/v1/events/stream', { withCredentials: true });

    source.addEventListener('connected', () => {
      setConnected(true);
    });

    const invalidateProject = () => {
      void Promise.all([
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
        qc.invalidateQueries({ queryKey: ['project'] }),
        qc.invalidateQueries({ queryKey: ['projects'] }),
      ]);
    };

    source.addEventListener('notification_created', () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    });

    source.addEventListener('task_changed', () => {
      void qc.invalidateQueries({ queryKey: ['project-tasks'] });
      void qc.invalidateQueries({ queryKey: ['task-detail'] });
      invalidateProject();
    });

    source.addEventListener('bug_changed', () => {
      void qc.invalidateQueries({ queryKey: ['project-bugs'] });
      void qc.invalidateQueries({ queryKey: ['bug-detail'] });
      invalidateProject();
    });

    source.addEventListener('comment_added', () => {
      void qc.invalidateQueries({ queryKey: ['task-detail'] });
      void qc.invalidateQueries({ queryKey: ['bug-detail'] });
      invalidateProject();
    });

    source.addEventListener('member_joined', () => {
      void qc.invalidateQueries({ queryKey: ['project-members'] });
      void qc.invalidateQueries({ queryKey: ['project-invites'] });
      invalidateProject();
    });

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      setConnected(false);
      source.close();
    };
  }, [enabled, qc]);

  return { connected };
}
