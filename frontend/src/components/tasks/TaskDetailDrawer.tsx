import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  ExternalLink,
  GitCommitHorizontal,
  GitPullRequest,
  History,
  Loader2,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MarkdownEditor, MarkdownViewer } from '@/components/ui/MarkdownEditor';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-panels';
import { useAuth } from '@/hooks/useAuth';
import {
  useDeleteTask,
  useProjectMembers,
  useProjectMilestones,
  useTaskDetail,
  useUpdateTask,
} from '@/hooks/useProjects';
import { ApiError, apiDelete, apiPatch, apiPost } from '@/lib/api';
import { KANBAN_STATUS_ORDER } from '@/lib/statusTokens';
import type { KanbanStatus, TaskPriority } from '@/types/dashboard';

interface TaskDetailDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

const PRIORITY_OPTIONS: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low'];

function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function TaskDetailDrawer({ taskId, onClose }: TaskDetailDrawerProps) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: detail, isLoading, isError, refetch } = useTaskDetail(taskId);

  const projectId = detail?.task.projectId;
  const { data: membersData } = useProjectMembers(projectId);
  const { data: milestones = [] } = useProjectMilestones(projectId);

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!taskId) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [taskId, onClose]);

  const addSubtask = useMutation({
    mutationFn: (titles: string[]) => apiPost(`/api/v1/tasks/${taskId}/subtasks`, { titles }),
    onSuccess: async () => {
      setNewSubtaskTitle('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['task-detail', taskId] }),
        qc.invalidateQueries({ queryKey: ['project-tasks'] }),
      ]);
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Failed to add subtask.'),
  });

  const toggleSubtask = useMutation({
    mutationFn: ({ subtaskId, isCompleted }: { subtaskId: string; isCompleted: boolean }) =>
      apiPatch(`/api/v1/subtasks/${subtaskId}`, { isCompleted }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['task-detail', taskId] }),
        qc.invalidateQueries({ queryKey: ['project-tasks'] }),
      ]);
    },
  });

  const removeSubtask = useMutation({
    mutationFn: (subtaskId: string) => apiDelete(`/api/v1/subtasks/${subtaskId}`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['task-detail', taskId] }),
        qc.invalidateQueries({ queryKey: ['project-tasks'] }),
      ]);
    },
  });

  const addComment = useMutation({
    mutationFn: (body: string) => apiPost(`/api/v1/tasks/${taskId}/comments`, { body }),
    onSuccess: async () => {
      setCommentBody('');
      await qc.invalidateQueries({ queryKey: ['task-detail', taskId] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Failed to post comment.'),
  });

  const members = useMemo(() => membersData?.members ?? [], [membersData]);

  // Detect active @mention token at end of comment input
  const mentionSuggestions = useMemo(() => {
    const match = commentBody.match(/(?:^|\s)@([a-zA-Z0-9_]*)$/);
    if (!match) return [];
    const prefix = match[1].toLowerCase();
    return members
      .filter(
        (m) => m.username.toLowerCase().includes(prefix) || m.name.toLowerCase().includes(prefix)
      )
      .slice(0, 5);
  }, [commentBody, members]);

  if (!taskId) return null;

  const task = detail?.task;
  const canWrite = detail ? detail.userRole !== 'Viewer' : false;
  const canDelete = detail
    ? detail.userRole === 'Owner' ||
      detail.userRole === 'Admin' ||
      (detail.userRole === 'Member' && detail.task.createdBy === user?.id)
    : false;

  const completedSubtasks = detail?.subtasks.filter((s) => s.isCompleted).length ?? 0;
  const totalSubtasks = detail?.subtasks.length ?? 0;

  async function saveTitle() {
    if (!task || !titleDraft.trim() || titleDraft.trim() === task.title) {
      setEditingTitle(false);
      return;
    }
    try {
      await updateTask.mutateAsync({ taskId: task.id, title: titleDraft.trim() });
      setEditingTitle(false);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update title.');
    }
  }

  async function saveDescription() {
    if (!task) return;
    try {
      await updateTask.mutateAsync({ taskId: task.id, description: descDraft });
      setEditingDesc(false);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to update description.');
    }
  }

  function handleAddLabel(e: FormEvent) {
    e.preventDefault();
    if (!task || !canWrite) return;
    const clean = labelInput.trim();
    if (!clean || task.labels.includes(clean)) return;
    setLabelInput('');
    void updateTask.mutateAsync({
      taskId: task.id,
      labels: [...task.labels, clean].slice(0, 10),
    });
  }

  function insertMention(username: string) {
    setCommentBody((prev) => prev.replace(/@([a-zA-Z0-9_]*)$/, `@${username} `));
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Task details"
    >
      <div
        className="fixed inset-0 bg-[#090B10]/70 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full flex-col border-l border-[#262B38] bg-[#11141C] shadow-2xl sm:max-w-[560px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#262B38] px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            {task ? (
              <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs font-medium text-[#A1A7B5]">
                {task.issueKey}
              </span>
            ) : (
              <Skeleton className="h-5 w-20" />
            )}
            {detail && detail.userRole === 'Viewer' ? (
              <Badge variant="default">Read-only Viewer</Badge>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            {canWrite && task ? (
              <Button variant="ai" size="sm" asChild>
                <Link to={`/ai?taskId=${task.id}`}>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Ask AI</span>
                </Link>
              </Button>
            ) : null}

            {canDelete && task ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deleteTask.isPending}
                    onClick={async () => {
                      await deleteTask.mutateAsync(task.id);
                      onClose();
                    }}
                  >
                    {deleteTask.isPending ? 'Deleting...' : 'Confirm Delete'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete task"
                  title="Delete task"
                  onClick={() => setConfirmDelete(true)}
                  className="text-[#8B92A5] hover:text-[#EF4444]"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )
            ) : null}

            <Button
              variant="ghost"
              size="icon"
              aria-label="Close drawer"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px]"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {actionError ? (
            <div
              role="alert"
              className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
            >
              {actionError}
            </div>
          ) : null}

          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-7 w-4/5" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
              <Skeleton className="h-32 w-full" />
            </div>
          ) : isError || !detail || !task ? (
            <ErrorState
              title="Unable to load task details"
              message="Check your permissions or try reloading this task."
              onRetry={() => void refetch()}
            />
          ) : (
            <>
              {/* Title */}
              <div>
                {editingTitle && canWrite ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void saveTitle();
                      }}
                      className="w-full rounded-[6px] border border-[#6366F1] bg-[#0D1017] px-3 py-2 text-lg font-semibold text-[#F4F5F7] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => void saveTitle()} disabled={updateTask.isPending}>
                        Save Title
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setTitleDraft(task.title);
                          setEditingTitle(false);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <h2
                    onClick={() => {
                      if (canWrite) {
                        setTitleDraft(task.title);
                        setEditingTitle(true);
                      }
                    }}
                    className={`text-lg font-semibold tracking-tight text-[#F4F5F7] ${
                      canWrite ? 'cursor-pointer rounded px-1 -mx-1 hover:bg-[#181C26]' : ''
                    }`}
                  >
                    {task.title}
                  </h2>
                )}
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#262B38] bg-[#0D1017] p-3.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="detail-status" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Status
                  </label>
                  <select
                    id="detail-status"
                    disabled={!canWrite || updateTask.isPending}
                    value={task.status}
                    onChange={(e) =>
                      void updateTask.mutateAsync({
                        taskId: task.id,
                        status: e.target.value as KanbanStatus,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7] disabled:opacity-60"
                  >
                    {KANBAN_STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="detail-priority" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Priority
                  </label>
                  <select
                    id="detail-priority"
                    disabled={!canWrite || updateTask.isPending}
                    value={task.priority}
                    onChange={(e) =>
                      void updateTask.mutateAsync({
                        taskId: task.id,
                        priority: e.target.value as TaskPriority,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7] disabled:opacity-60"
                  >
                    {PRIORITY_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="detail-assignee" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Assignee
                  </label>
                  <select
                    id="detail-assignee"
                    disabled={!canWrite || updateTask.isPending}
                    value={task.assignee?.id ?? ''}
                    onChange={(e) =>
                      void updateTask.mutateAsync({
                        taskId: task.id,
                        assigneeId: e.target.value || null,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7] disabled:opacity-60"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (@{m.username})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="detail-milestone" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Milestone
                  </label>
                  <select
                    id="detail-milestone"
                    disabled={!canWrite || updateTask.isPending}
                    value={task.milestone?.id ?? ''}
                    onChange={(e) =>
                      void updateTask.mutateAsync({
                        taskId: task.id,
                        milestoneId: e.target.value || null,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7] disabled:opacity-60"
                  >
                    <option value="">No Milestone</option>
                    {milestones.map((ms) => (
                      <option key={ms.id} value={ms.id}>
                        {ms.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="detail-due" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Due Date
                  </label>
                  <input
                    id="detail-due"
                    type="date"
                    disabled={!canWrite || updateTask.isPending}
                    value={task.dueDate ? task.dueDate.slice(0, 10) : ''}
                    onChange={(e) =>
                      void updateTask.mutateAsync({
                        taskId: task.id,
                        dueDate: e.target.value ? `${e.target.value}T00:00:00.000Z` : null,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Labels */}
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">Labels</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {task.labels.map((lbl) => (
                    <span
                      key={lbl}
                      className="inline-flex items-center gap-1 rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 text-xs text-[#CBD5E1]"
                    >
                      {lbl}
                      {canWrite ? (
                        <button
                          type="button"
                          aria-label={`Remove label ${lbl}`}
                          onClick={() =>
                            void updateTask.mutateAsync({
                              taskId: task.id,
                              labels: task.labels.filter((l) => l !== lbl),
                            })
                          }
                          className="cursor-pointer text-[#8B92A5] hover:text-[#F4F5F7]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      ) : null}
                    </span>
                  ))}
                  {canWrite ? (
                    <form onSubmit={handleAddLabel} className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        value={labelInput}
                        onChange={(e) => setLabelInput(e.target.value)}
                        placeholder="+ label"
                        className="h-7 w-24 rounded border border-[#262B38] bg-[#0D1017] px-2 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
                      />
                    </form>
                  ) : null}
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Description
                  </p>
                  {canWrite && !editingDesc ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDescDraft(task.description);
                        setEditingDesc(true);
                      }}
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
                {editingDesc && canWrite ? (
                  <div className="space-y-2">
                    <MarkdownEditor value={descDraft} onChange={setDescDraft} rows={5} />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setDescDraft(task.description);
                          setEditingDesc(false);
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={updateTask.isPending}
                        onClick={() => void saveDescription()}
                      >
                        {updateTask.isPending ? 'Saving...' : 'Save Description'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-3.5">
                    <MarkdownViewer content={task.description} />
                  </div>
                )}
              </div>

              {/* Subtasks */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Subtasks
                  </p>
                  <span className="font-mono text-xs text-[#A1A7B5]">
                    {completedSubtasks}/{totalSubtasks}
                  </span>
                </div>

                {totalSubtasks > 0 ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
                    <div
                      className="h-full rounded-full bg-[#10B981] transition-all"
                      style={{ width: `${Math.round((completedSubtasks / totalSubtasks) * 100)}%` }}
                    />
                  </div>
                ) : null}

                <div className="space-y-1.5">
                  {detail.subtasks.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2"
                    >
                      <button
                        type="button"
                        disabled={!canWrite || toggleSubtask.isPending}
                        onClick={() =>
                          toggleSubtask.mutate({ subtaskId: sub.id, isCompleted: !sub.isCompleted })
                        }
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left disabled:cursor-default"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            sub.isCompleted
                              ? 'border-[#10B981] bg-[#10B981] text-[#090B10]'
                              : 'border-[#363D4E] bg-[#181C26]'
                          }`}
                        >
                          {sub.isCompleted ? <Check className="h-3 w-3 stroke-[3]" /> : null}
                        </span>
                        <span
                          className={`truncate text-xs ${
                            sub.isCompleted ? 'text-[#8B92A5] line-through' : 'text-[#F4F5F7]'
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>

                      {canWrite ? (
                        <button
                          type="button"
                          aria-label={`Delete subtask ${sub.title}`}
                          onClick={() => removeSubtask.mutate(sub.id)}
                          className="cursor-pointer p-1 text-[#8B92A5] hover:text-[#EF4444]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>

                {canWrite ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newSubtaskTitle.trim()) return;
                      addSubtask.mutate([newSubtaskTitle.trim()]);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      placeholder="Add a checklist item..."
                      className="h-9 flex-1 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      disabled={addSubtask.isPending || !newSubtaskTitle.trim()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add</span>
                    </Button>
                  </form>
                ) : null}
              </div>

              {/* Linked GitHub Activity */}
              {detail.githubLinks.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Linked Commits & PRs
                  </p>
                  <div className="space-y-1.5">
                    {detail.githubLinks.map((link) => (
                      <a
                        key={link.id}
                        href={link.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 rounded-md border border-[#262B38] bg-[#0D1017] px-3 py-2 text-xs hover:border-[#363D4E]"
                      >
                        <span className="flex min-w-0 items-center gap-2 text-[#F4F5F7]">
                          {link.linkType === 'pr' ? (
                            <GitPullRequest className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                          ) : (
                            <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                          )}
                          <span className="font-mono text-[#A1A7B5]">{link.externalRef}</span>
                          <span className="truncate">{link.title}</span>
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8B92A5]" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Comments & Activity Tabs */}
              <div className="space-y-3 border-t border-[#262B38] pt-4">
                <div className="flex gap-2" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'comments'}
                    onClick={() => setActiveTab('comments')}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                      activeTab === 'comments'
                        ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                        : 'text-[#A1A7B5] hover:bg-[#181C26]'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Comments ({detail.comments.length})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'activity'}
                    onClick={() => setActiveTab('activity')}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                      activeTab === 'activity'
                        ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                        : 'text-[#A1A7B5] hover:bg-[#181C26]'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>Activity ({detail.activity.length})</span>
                  </button>
                </div>

                {activeTab === 'comments' ? (
                  <div className="space-y-3">
                    {detail.comments.length === 0 ? (
                      <p className="text-xs text-[#8B92A5]">
                        No comments yet. Mention teammates with <span className="font-mono">@username</span>.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {detail.comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3"
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-[#F4F5F7]">
                                {comment.authorName}{' '}
                                <span className="font-mono text-[#8B92A5]">
                                  @{comment.authorUsername}
                                </span>
                              </span>
                              <span className="text-[11px] text-[#8B92A5]">
                                {formatRelativeTime(comment.createdAt)}
                              </span>
                            </div>
                            <MarkdownViewer content={comment.body} />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Comment form with @mention autocomplete */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!commentBody.trim()) return;
                        addComment.mutate(commentBody.trim());
                      }}
                      className="relative space-y-2"
                    >
                      {mentionSuggestions.length > 0 ? (
                        <div className="rounded-md border border-[#363D4E] bg-[#181C26] p-1 shadow-lg">
                          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8B92A5]">
                            Mention Member
                          </p>
                          {mentionSuggestions.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => insertMention(m.username)}
                              className="flex w-full cursor-pointer items-center justify-between rounded px-2 py-1.5 text-left text-xs text-[#F4F5F7] hover:bg-[#6366F1]/20"
                            >
                              <span>{m.name}</span>
                              <span className="font-mono text-[#8B92A5]">@{m.username}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      <textarea
                        rows={3}
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        placeholder="Write a comment... Type @ to mention a project member"
                        className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-2.5 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
                      />
                      <div className="flex justify-end">
                        <Button
                          type="submit"
                          size="sm"
                          disabled={addComment.isPending || !commentBody.trim()}
                        >
                          {addComment.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>Post Comment</span>
                        </Button>
                      </div>
                    </form>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {detail.activity.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2 text-xs"
                      >
                        <span className="text-[#CBD5E1]">
                          <span className="font-mono text-[#818CF8]">@{act.actorUsername}</span>{' '}
                          <span>{act.actionType.replace(/_/g, ' ')}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-[#8B92A5]">
                          {formatRelativeTime(act.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
