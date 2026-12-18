import { useMemo, useState, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Edit3,
  Eye,
  Info,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MarkdownViewer } from '@/components/ui/MarkdownEditor';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-panels';
import {
  streamAiChat,
  useAiConversationDetail,
  useAiConversations,
  useAiStatus,
  useDeleteAiConversation,
  useRenameAiConversation,
} from '@/hooks/useAiAssistant';
import { useProjects } from '@/hooks/useProjects';

type AiMode = 'chat' | 'explain' | 'debug' | 'breakdown' | 'ci_diagnose';

const MODE_LABELS: Array<{ id: AiMode; label: string }> = [
  { id: 'chat', label: 'Project Chat' },
  { id: 'explain', label: 'Explain Code' },
  { id: 'debug', label: 'Debug Bug / Stack' },
  { id: 'breakdown', label: 'Task Breakdown' },
  { id: 'ci_diagnose', label: 'CI Failure Diagnosis' },
];

export function AiAssistantPage() {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialBugId = searchParams.get('bugId');
  const initialTaskId = searchParams.get('taskId');
  const initialRunId = searchParams.get('runId');

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [mode, setMode] = useState<AiMode>(
    initialBugId ? 'debug' : initialRunId ? 'ci_diagnose' : initialTaskId ? 'breakdown' : 'chat'
  );
  const [prompt, setPrompt] = useState('');
  const [snippet, setSnippet] = useState('');
  const [showContextPreview, setShowContextPreview] = useState(false);
  const [showSnippetInput, setShowSnippetInput] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: status } = useAiStatus();
  const { data: projects = [] } = useProjects();
  const {
    data: conversations = [],
    isLoading: isConvListLoading,
    isError: isConvListError,
    refetch: refetchConvList,
  } = useAiConversations();
  const { data: activeConv } = useAiConversationDetail(selectedConversationId);

  const renameConv = useRenameAiConversation();
  const deleteConv = useDeleteAiConversation();

  const effectiveProjectId = activeConv?.conversation.projectId ?? (selectedProjectId || null);
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === effectiveProjectId) ?? null,
    [projects, effectiveProjectId]
  );

  const isViewerRestricted =
    selectedProject?.userRole === 'Viewer' || activeConv?.userProjectRole === 'Viewer';

  const contextType: 'general' | 'project' | 'task' | 'bug' | 'workflow_run' = initialBugId
    ? 'bug'
    : initialTaskId
      ? 'task'
      : initialRunId
        ? 'workflow_run'
        : effectiveProjectId
          ? 'project'
          : 'general';

  const contextId = initialBugId ?? initialTaskId ?? initialRunId ?? null;

  async function handleSend() {
    if (!prompt.trim() || isStreaming || isViewerRestricted) return;
    setErrorMsg(null);
    const submittedPrompt = prompt.trim();
    const submittedSnippet = snippet.trim();
    setPendingUserMsg(submittedPrompt);
    setStreamingReply('');
    setPrompt('');
    setSnippet('');
    setIsStreaming(true);

    try {
      const result = await streamAiChat({
        conversationId: selectedConversationId,
        projectId: effectiveProjectId,
        contextType,
        contextId,
        mode,
        prompt: submittedPrompt,
        codeOrLogSnippet: submittedSnippet,
        onMeta: (meta) => {
          setSelectedConversationId(meta.conversationId);
        },
        onDelta: (delta) => {
          setStreamingReply((prev) => prev + delta);
        },
      });

      const targetConvId = result.conversationId ?? selectedConversationId;
      if (targetConvId) {
        setSelectedConversationId(targetConvId);
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['ai-conversations'] }),
        qc.invalidateQueries({ queryKey: ['ai-conversation', targetConvId] }),
        qc.invalidateQueries({ queryKey: ['ai-status'] }),
      ]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send prompt.');
    } finally {
      setIsStreaming(false);
      setPendingUserMsg(null);
      setStreamingReply('');
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  async function copyMessage(id: string, content: string) {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  return (
    <div className="mx-auto flex h-[calc(100dvh-60px)] md:h-[calc(100dvh-56px)] w-full max-w-[1440px] flex-col lg:flex-row">
      {/* Left Conversation History Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[#262B38] bg-[#11141C] lg:w-72 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-2 border-b border-[#262B38] p-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#F4F5F7]">
              AI Threads
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedConversationId(null);
              if (initialBugId || initialTaskId || initialRunId) {
                setSearchParams({});
              }
            }}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span>New</span>
          </Button>
        </div>

        <div className="max-h-44 flex-1 space-y-1 overflow-y-auto p-2 lg:max-h-none">
          {isConvListError ? (
            <ErrorState
              title="Failed to load threads"
              message="Retry fetching AI conversations."
              onRetry={() => void refetchConvList()}
            />
          ) : isConvListLoading ? (
            <div className="space-y-2 p-1">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="p-3 text-xs text-[#8B92A5]">
              No AI conversations yet. Start a thread using the composer.
            </p>
          ) : (
            conversations.map((conv) => {
              const active = conv.id === selectedConversationId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-md px-2.5 py-2 text-xs ${
                    active
                      ? 'bg-[#8B5CF6]/18 text-[#F4F5F7]'
                      : 'text-[#A1A7B5] hover:bg-[#181C26] hover:text-[#F4F5F7]'
                  }`}
                >
                  {renamingId === conv.id ? (
                    <form
                      className="flex flex-1 gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!renameDraft.trim()) return;
                        renameConv.mutate(
                          { id: conv.id, title: renameDraft.trim() },
                          { onSuccess: () => setRenamingId(null) }
                        );
                      }}
                    >
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => setRenamingId(null)}
                        className="h-7 flex-1 rounded border border-[#8B5CF6] bg-[#0D1017] px-2 text-xs text-[#F4F5F7]"
                      />
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedConversationId(conv.id)}
                        className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium"
                      >
                        {conv.title}
                      </button>
                      <div className="flex shrink-0 items-center gap-0.5 opacity-80 group-hover:opacity-100">
                        <button
                          type="button"
                          aria-label={`Rename ${conv.title}`}
                          onClick={() => {
                            setRenamingId(conv.id);
                            setRenameDraft(conv.title);
                          }}
                          className="cursor-pointer rounded p-1 text-[#8B92A5] hover:text-[#F4F5F7]"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${conv.title}`}
                          onClick={() => {
                            deleteConv.mutate(conv.id, {
                              onSuccess: () => {
                                if (selectedConversationId === conv.id) {
                                  setSelectedConversationId(null);
                                }
                              },
                            });
                          }}
                          className="cursor-pointer rounded p-1 text-[#8B92A5] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main AI Workspace */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#090B10]">
        {/* Top Context & Quota Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262B38] bg-[#11141C] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Assistant mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as AiMode)}
              className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs font-medium text-[#F4F5F7]"
            >
              {MODE_LABELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Attach project context"
              disabled={Boolean(selectedConversationId)}
              value={effectiveProjectId ?? ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
            >
              <option value="">General Workspace (No Project)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.key} — {p.name} ({p.userRole})
                </option>
              ))}
            </select>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowContextPreview((p) => !p)}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Context Preview</span>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            {status ? (
              <>
                <Badge variant={status.configured ? 'ai' : 'warning'}>
                  {status.configured ? status.model : 'GEMINI_API_KEY Unset'}
                </Badge>
                <span className="font-mono text-xs text-[#A1A7B5]">
                  Quota: {status.usedToday}/{status.dailyQuotaLimit} today
                </span>
              </>
            ) : null}
          </div>
        </div>

        {/* Notices */}
        {status && !status.configured ? (
          <div className="flex items-start gap-2.5 border-b border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#FCD34D]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>AI API key not configured:</strong> Set <code>GEMINI_API_KEY</code> in{' '}
              <code>.env</code> or <code>backend/.env</code> and restart the backend to enable live
              Gemini streaming.
            </span>
          </div>
        ) : null}

        {showContextPreview ? (
          <div className="border-b border-[#262B38] bg-[#0D1017] px-4 py-3 text-xs text-[#A1A7B5]">
            <p className="font-semibold text-[#F4F5F7]">Attached Server Context Preview</p>
            <p className="mt-1">
              Scope: <span className="font-mono text-[#C4B5FD]">{contextType}</span>
              {selectedProject ? ` (${selectedProject.key} — ${selectedProject.name})` : ''}
              {contextId ? ` · Entity ID: ${contextId}` : ''}
            </p>
            <p className="mt-1 text-[11px] text-[#8B92A5]">
              DevFlow attaches only metadata within projects where you hold Member/Admin/Owner
              permissions. Secrets and unrelated workspaces are never included.
            </p>
          </div>
        ) : null}

        {/* Messages Stream */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
          {!selectedConversationId && !pendingUserMsg ? (
            <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-3 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-[#F4F5F7]">DevFlow AI Assistant</h2>
              <p className="text-xs leading-5 text-[#A1A7B5]">
                Ask architectural questions, paste code snippets or stack traces, break down
                complex sprint tasks, or diagnose failed GitHub Actions workflows.
              </p>
            </div>
          ) : null}

          {(activeConv?.messages ?? []).map((msg) => (
            <div
              key={msg.id}
              className={`rounded-lg border p-4 ${
                msg.role === 'user'
                  ? 'ml-auto max-w-3xl border-[#262B38] bg-[#181C26]'
                  : 'max-w-4xl border-[#8B5CF6]/30 bg-[#11141C]'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#F4F5F7]">
                  {msg.role === 'user' ? 'You' : 'DevFlow'}
                  {msg.role === 'assistant' && msg.model ? (
                    <span className="ml-2 font-mono text-[11px] font-normal text-[#8B92A5]">
                      {msg.model}
                    </span>
                  ) : null}
                </span>
                {msg.role === 'assistant' ? (
                  <button
                    type="button"
                    onClick={() => void copyMessage(msg.id, msg.content)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#8B92A5] hover:text-[#F4F5F7]"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-3 w-3 text-[#10B981]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
              <MarkdownViewer content={msg.content} />
            </div>
          ))}

          {pendingUserMsg ? (
            <div className="ml-auto max-w-3xl rounded-lg border border-[#262B38] bg-[#181C26] p-4">
              <p className="mb-1.5 text-xs font-semibold text-[#F4F5F7]">You</p>
              <MarkdownViewer content={pendingUserMsg} />
            </div>
          ) : null}

          {isStreaming ? (
            <div className="max-w-4xl rounded-lg border border-[#8B5CF6]/40 bg-[#11141C] p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#C4B5FD]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Generating response...</span>
              </div>
              {streamingReply ? (
                <MarkdownViewer content={streamingReply} />
              ) : (
                <Skeleton className="h-12 w-full" />
              )}
            </div>
          ) : null}

          {errorMsg ? (
            <div
              role="alert"
              className="max-w-3xl rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#FCA5A5]"
            >
              {errorMsg}
            </div>
          ) : null}
        </div>

        {/* Bottom Prompt Composer */}
        <div className="border-t border-[#262B38] bg-[#11141C] p-3 md:p-4">
          {isViewerRestricted ? (
            <div className="flex items-center gap-2.5 rounded-md border border-[#262B38] bg-[#0D1017] p-3 text-xs text-[#A1A7B5]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>
                Viewers have read-only access to AI history in this project and cannot submit new
                prompts or trigger AI actions.
              </span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {showSnippetInput ? (
                <textarea
                  rows={4}
                  value={snippet}
                  onChange={(e) => setSnippet(e.target.value)}
                  placeholder="Paste code, stack trace, or CI failure logs..."
                  className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#090B10] p-2.5 font-mono text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#8B5CF6] focus:outline-none"
                />
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <textarea
                  rows={2}
                  value={prompt}
                  disabled={isStreaming}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask DevFlow... (Enter to send, Shift+Enter for new line)"
                  className="flex-1 resize-none rounded-[6px] border border-[#262B38] bg-[#0D1017] p-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#8B5CF6] focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowSnippetInput((p) => !p)}
                  >
                    <Code2 className="h-4 w-4" />
                    <span>{showSnippetInput ? 'Hide Snippet' : 'Attach Code/Log'}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="ai"
                    disabled={isStreaming || !prompt.trim()}
                    onClick={() => void handleSend()}
                  >
                    {isStreaming ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>Send</span>
                  </Button>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-[#8B92A5]">
                <Info className="h-3 w-3 shrink-0" />
                <span>AI suggestions must be reviewed before production use.</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
