import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ChevronDown,
  ChevronUp,
  History,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  Terminal,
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
import { useBugDetail, useDeleteBug, useUpdateBug } from '@/hooks/useBugs';
import { useProjectMembers, useProjectMilestones } from '@/hooks/useProjects';
import { ApiError, apiPost } from '@/lib/api';
import {
  BUG_SEVERITY_META,
  BUG_SEVERITY_ORDER,
  BUG_STATUS_META,
  BUG_STATUS_ORDER,
} from '@/lib/statusTokens';
import type { BugSeverity, BugStatus } from '@/types/bug';

interface BugDetailDrawerProps {
  bugId: string | null;
  onClose: () => void;
}

function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function BugDetailDrawer({ bugId, onClose }: BugDetailDrawerProps) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: detail, isLoading, isError, refetch } = useBugDetail(bugId);

  const projectId = detail?.bug.projectId;
  const { data: membersData } = useProjectMembers(projectId);
  const { data: milestones = [] } = useProjectMilestones(projectId);

  const updateBug = useUpdateBug();
  const deleteBug = useDeleteBug();

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [editingResolution, setEditingResolution] = useState(false);
  const [resolutionDraft, setResolutionDraft] = useState('');
  const [editingStack, setEditingStack] = useState(false);
  const [stackDraft, setStackDraft] = useState('');
  const [stackExpanded, setStackExpanded] = useState(true);
  const [commentBody, setCommentBody] = useState('');
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!bugId) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bugId, onClose]);

  const addComment = useMutation({
    mutationFn: (body: string) => apiPost(`/api/v1/bugs/${bugId}/comments`, { body }),
    onSuccess: async () => {
      setCommentBody('');
      await qc.invalidateQueries({ queryKey: ['bug-detail', bugId] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Failed to post comment.'),
  });

  const members = useMemo(() => membersData?.members ?? [], [membersData]);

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

  if (!bugId) return null;

  const bug = detail?.bug;
  const canWrite = detail ? detail.userRole !== 'Viewer' : false;
  const canDelete = detail
    ? detail.userRole === 'Owner' ||
      detail.userRole === 'Admin' ||
      (detail.userRole === 'Member' && detail.bug.createdBy === user?.id)
    : false;

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Bug details"
    >
      <div
        className="fixed inset-0 bg-[#090B10]/70 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="relative z-10 flex h-full w-full flex-col border-l border-[#262B38] bg-[#11141C] shadow-2xl sm:max-w-[560px]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#262B38] px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            {bug ? (
              <>
                <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs font-medium text-[#A1A7B5]">
                  {bug.issueKey}
                </span>
                <Badge variant={BUG_SEVERITY_META[bug.severity].badgeVariant}>{bug.severity}</Badge>
                <Badge variant={BUG_STATUS_META[bug.status].badgeVariant}>{bug.status}</Badge>
              </>
            ) : (
              <Skeleton className="h-5 w-32" />
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {canDelete && bug ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deleteBug.isPending}
                    onClick={async () => {
                      await deleteBug.mutateAsync(bug.id);
                      onClose();
                    }}
                  >
                    {deleteBug.isPending ? 'Deleting...' : 'Confirm'}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete bug"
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
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          ) : isError || !detail || !bug ? (
            <ErrorState
              title="Unable to load bug details"
              message="Check permissions or retry loading this defect."
              onRetry={() => void refetch()}
            />
          ) : (
            <>
              <div className="space-y-2">
                {editingTitle && canWrite ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={titleDraft}
                      onChange={(e) => setTitleDraft(e.target.value)}
                      className="w-full rounded-[6px] border border-[#6366F1] bg-[#0D1017] px-3 py-2 text-base font-semibold text-[#F4F5F7]"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        disabled={updateBug.isPending}
                        onClick={async () => {
                          if (!titleDraft.trim()) return;
                          await updateBug.mutateAsync({ bugId: bug.id, title: titleDraft.trim() });
                          setEditingTitle(false);
                        }}
                      >
                        Save
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setEditingTitle(false)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <h2
                    onClick={() => {
                      if (canWrite) {
                        setTitleDraft(bug.title);
                        setEditingTitle(true);
                      }
                    }}
                    className={`text-lg font-semibold tracking-tight text-[#F4F5F7] ${
                      canWrite ? 'cursor-pointer rounded px-1 -mx-1 hover:bg-[#181C26]' : ''
                    }`}
                  >
                    {bug.title}
                  </h2>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B92A5]">
                  <span>
                    Reported by{' '}
                    <span className="font-mono text-[#CBD5E1]">
                      @{bug.reporter?.username ?? 'unknown'}
                    </span>{' '}
                    {formatRelativeTime(bug.createdAt)}
                  </span>
                  {bug.environment ? (
                    <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-[11px] text-[#CBD5E1]">
                      {bug.environment}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Metadata Controls */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#262B38] bg-[#0D1017] p-3.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="bug-detail-status" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Status
                  </label>
                  <select
                    id="bug-detail-status"
                    disabled={!canWrite || updateBug.isPending}
                    value={bug.status}
                    onChange={(e) =>
                      void updateBug.mutateAsync({ bugId: bug.id, status: e.target.value as BugStatus })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
                  >
                    {BUG_STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="bug-detail-severity" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Severity
                  </label>
                  <select
                    id="bug-detail-severity"
                    disabled={!canWrite || updateBug.isPending}
                    value={bug.severity}
                    onChange={(e) =>
                      void updateBug.mutateAsync({
                        bugId: bug.id,
                        severity: e.target.value as BugSeverity,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
                  >
                    {BUG_SEVERITY_ORDER.map((sev) => (
                      <option key={sev} value={sev}>
                        {sev}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label htmlFor="bug-detail-assignee" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Assignee
                  </label>
                  <select
                    id="bug-detail-assignee"
                    disabled={!canWrite || updateBug.isPending}
                    value={bug.assignee?.id ?? ''}
                    onChange={(e) =>
                      void updateBug.mutateAsync({
                        bugId: bug.id,
                        assigneeId: e.target.value || null,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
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
                  <label htmlFor="bug-detail-milestone" className="text-[11px] font-medium uppercase tracking-wider text-[#8B92A5]">
                    Milestone
                  </label>
                  <select
                    id="bug-detail-milestone"
                    disabled={!canWrite || updateBug.isPending}
                    value={bug.milestone?.id ?? ''}
                    onChange={(e) =>
                      void updateBug.mutateAsync({
                        bugId: bug.id,
                        milestoneId: e.target.value || null,
                      })
                    }
                    className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#181C26] px-2.5 text-xs text-[#F4F5F7] disabled:opacity-60"
                  >
                    <option value="">No Milestone</option>
                    {milestones.map((ms) => (
                      <option key={ms.id} value={ms.id}>
                        {ms.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Steps & Behavior */}
              <div className="space-y-3">
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Steps to Reproduce
                  </p>
                  <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-3.5">
                    <MarkdownViewer
                      content={bug.stepsToReproduce}
                      emptyPlaceholder="No reproduction steps provided."
                    />
                  </div>
                </div>

                {bug.expectedBehavior || bug.actualBehavior ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-3">
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
                        Expected
                      </p>
                      <p className="text-xs text-[#CBD5E1]">{bug.expectedBehavior || '—'}</p>
                    </div>
                    <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-3">
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#EF4444]">
                        Actual
                      </p>
                      <p className="text-xs text-[#CBD5E1]">{bug.actualBehavior || '—'}</p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Stack Trace Viewer */}
              <div className="rounded-lg border border-[#262B38] bg-[#0D1017]">
                <div className="flex items-center justify-between border-b border-[#262B38] px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setStackExpanded((p) => !p)}
                    className="flex cursor-pointer items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A1A7B5]"
                  >
                    <Terminal className="h-3.5 w-3.5 text-[#EF4444]" />
                    <span>Stack Trace / Error Logs</span>
                    {stackExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <div className="flex items-center gap-1.5">
                    {canWrite ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setStackDraft(bug.stackTrace);
                          setEditingStack((p) => !p);
                          setStackExpanded(true);
                        }}
                      >
                        {editingStack ? 'Cancel' : 'Edit'}
                      </Button>
                    ) : null}
                    <Button variant="ai" size="sm" asChild>
                      <Link to={`/ai?bugId=${bug.id}`}>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>AI Diagnose</span>
                      </Link>
                    </Button>
                  </div>
                </div>

                {stackExpanded ? (
                  editingStack && canWrite ? (
                    <div className="space-y-2 p-3">
                      <textarea
                        rows={5}
                        value={stackDraft}
                        onChange={(e) => setStackDraft(e.target.value)}
                        className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#090B10] p-2.5 font-mono text-xs text-[#FCA5A5]"
                      />
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          disabled={updateBug.isPending}
                          onClick={async () => {
                            await updateBug.mutateAsync({ bugId: bug.id, stackTrace: stackDraft });
                            setEditingStack(false);
                          }}
                        >
                          Save Stack Trace
                        </Button>
                      </div>
                    </div>
                  ) : bug.stackTrace ? (
                    <pre className="max-h-56 overflow-auto p-3.5 font-mono text-xs leading-5 text-[#FCA5A5]">
                      {bug.stackTrace}
                    </pre>
                  ) : (
                    <p className="p-3.5 text-xs italic text-[#8B92A5]">
                      No stack trace attached.
                    </p>
                  )
                ) : null}
              </div>

              {/* Resolution Notes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#8B92A5]">
                    Resolution Notes
                  </p>
                  {canWrite && !editingResolution ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setResolutionDraft(bug.resolutionNotes);
                        setEditingResolution(true);
                      }}
                    >
                      Edit
                    </Button>
                  ) : null}
                </div>
                {editingResolution && canWrite ? (
                  <div className="space-y-2">
                    <MarkdownEditor
                      value={resolutionDraft}
                      onChange={setResolutionDraft}
                      placeholder="Document root cause and verification details..."
                      rows={4}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingResolution(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={updateBug.isPending}
                        onClick={async () => {
                          await updateBug.mutateAsync({
                            bugId: bug.id,
                            resolutionNotes: resolutionDraft,
                          });
                          setEditingResolution(false);
                        }}
                      >
                        Save Notes
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-[#262B38] bg-[#0D1017] p-3.5">
                    <MarkdownViewer
                      content={bug.resolutionNotes}
                      emptyPlaceholder="No resolution summary documented yet."
                    />
                  </div>
                )}
              </div>

              {/* Comments & Activity */}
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
                        No comments yet. Use <span className="font-mono">@username</span> to notify
                        teammates.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {detail.comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3"
                          >
                            <div className="mb-1.5 flex items-center justify-between text-xs">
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

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!commentBody.trim()) return;
                        addComment.mutate(commentBody.trim());
                      }}
                      className="space-y-2"
                    >
                      {mentionSuggestions.length > 0 ? (
                        <div className="rounded-md border border-[#363D4E] bg-[#181C26] p-1">
                          {mentionSuggestions.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                setCommentBody((prev) =>
                                  prev.replace(/@([a-zA-Z0-9_]*)$/, `@${m.username} `)
                                )
                              }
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
                        placeholder="Share debugging updates or @mention a teammate..."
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
                        className="flex items-center justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2 text-xs"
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
