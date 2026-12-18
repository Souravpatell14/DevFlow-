import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch } from '@/lib/api';

export interface AiStatusResponse {
  configured: boolean;
  model: string;
  dailyQuotaLimit: number;
  usedToday: number;
  remainingToday: number;
}

export interface AiConversationItem {
  id: string;
  projectId: string | null;
  contextType: 'general' | 'project' | 'task' | 'bug' | 'workflow_run';
  contextId: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model: string | null;
  createdAt: string;
}

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai-status'],
    queryFn: () => apiGet<AiStatusResponse>('/api/v1/ai/status'),
    staleTime: 20_000,
  });
}

export function useAiConversations(projectId?: string) {
  const qs = projectId ? `?projectId=${encodeURIComponent(projectId)}` : '';
  return useQuery({
    queryKey: ['ai-conversations', projectId ?? 'all'],
    queryFn: async () => {
      const res = await apiGet<{ conversations: AiConversationItem[] }>(
        `/api/v1/ai/conversations${qs}`
      );
      return res.conversations;
    },
    staleTime: 15_000,
  });
}

export function useAiConversationDetail(conversationId: string | null) {
  return useQuery({
    queryKey: ['ai-conversation', conversationId],
    queryFn: () =>
      apiGet<{
        userProjectRole: string | null;
        conversation: AiConversationItem;
        messages: AiMessageItem[];
      }>(`/api/v1/ai/conversations/${conversationId}`),
    enabled: Boolean(conversationId),
  });
}

export function useRenameAiConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiPatch(`/api/v1/ai/conversations/${id}`, { title }),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['ai-conversations'] }),
        qc.invalidateQueries({ queryKey: ['ai-conversation', vars.id] }),
      ]);
    },
  });
}

export function useDeleteAiConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/ai/conversations/${id}`),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['ai-conversations'] });
    },
  });
}

export async function streamAiChat(params: {
  conversationId?: string | null;
  projectId?: string | null;
  contextType: 'general' | 'project' | 'task' | 'bug' | 'workflow_run';
  contextId?: string | null;
  mode: 'chat' | 'explain' | 'debug' | 'breakdown' | 'ci_diagnose';
  prompt: string;
  codeOrLogSnippet?: string;
  onMeta?: (meta: { conversationId: string; model: string; contextSummary: string }) => void;
  onDelta: (delta: string) => void;
}): Promise<{ conversationId: string | null }> {
  const response = await fetch('/api/v1/ai/chat', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      conversationId: params.conversationId ?? null,
      projectId: params.projectId ?? null,
      contextType: params.contextType,
      contextId: params.contextId ?? null,
      mode: params.mode,
      prompt: params.prompt,
      codeOrLogSnippet: params.codeOrLogSnippet ?? '',
      stream: true,
    }),
  });

  if (!response.ok) {
    let message = `AI request failed (${response.status})`;
    try {
      const parsed = (await response.json()) as { error?: { message?: string } };
      if (parsed.error?.message) message = parsed.error.message;
    } catch {
      // ignore non-json error
    }
    throw new Error(message);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Streaming response body is unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let resolvedConversationId: string | null = params.conversationId ?? null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      let eventName = 'message';
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) eventName = line.slice(6).trim();
        if (line.startsWith('data:')) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      const payload = JSON.parse(dataLine) as Record<string, string>;
      if (eventName === 'meta') {
        resolvedConversationId = payload.conversationId ?? resolvedConversationId;
        params.onMeta?.({
          conversationId: payload.conversationId,
          model: payload.model,
          contextSummary: payload.contextSummary ?? '',
        });
      } else if (eventName === 'delta' && payload.delta) {
        params.onDelta(payload.delta);
      } else if (eventName === 'error') {
        throw new Error(payload.message ?? 'AI stream error');
      }
    }
  }

  return { conversationId: resolvedConversationId };
}
