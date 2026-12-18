import { useMemo, useState } from 'react';
import { CheckSquare } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { useUpdateTask } from '@/hooks/useProjects';
import {
  KANBAN_STATUS_META,
  KANBAN_STATUS_ORDER,
  PRIORITY_META,
} from '@/lib/statusTokens';
import type { KanbanStatus, MyTaskItem } from '@/types/dashboard';

interface MyTasksSectionProps {
  tasks?: MyTaskItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

type StatusFilter = 'All' | KanbanStatus;

export function MyTasksSection({
  tasks,
  isLoading,
  isError,
  onRetry,
}: MyTasksSectionProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortBy, setSortBy] = useState<'priority' | 'due'>('priority');
  const updateTask = useUpdateTask();
  const [optimisticStatuses, setOptimisticStatuses] = useState<
    Record<string, KanbanStatus>
  >({});

  const effectiveTasks = useMemo(() => {
    if (!tasks) return [];
    return tasks.map((task) => ({
      ...task,
      status: optimisticStatuses[task.id] ?? task.status,
    }));
  }, [tasks, optimisticStatuses]);

  const filteredTasks = useMemo(() => {
    const list =
      statusFilter === 'All'
        ? effectiveTasks
        : effectiveTasks.filter((t) => t.status === statusFilter);

    return [...list].sort((a, b) => {
      if (sortBy === 'priority') {
        return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
      }
      return a.dueDateIso.localeCompare(b.dueDateIso);
    });
  }, [effectiveTasks, statusFilter, sortBy]);

  const filterTabs: StatusFilter[] = ['All', ...KANBAN_STATUS_ORDER];

  return (
    <Card>
      <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
          <CardTitle>My Tasks</CardTitle>
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto">
          <span className="text-xs text-[#8B92A5]">Sort:</span>
          <Button
            variant={sortBy === 'priority' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setSortBy('priority')}
          >
            Priority
          </Button>
          <Button
            variant={sortBy === 'due' ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setSortBy('due')}
          >
            Due Date
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="tablist"
          aria-label="Filter tasks by status"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          {filterTabs.map((tab) => {
            const active = statusFilter === tab;
            return (
              <button
                key={tab}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`min-h-[44px] sm:min-h-[32px] shrink-0 cursor-pointer rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
                    : 'border-[#262B38] bg-[#181C26] text-[#A1A7B5] hover:border-[#363D4E] hover:text-[#F4F5F7]'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {isError ? (
          <ErrorState
            title="Unable to load tasks"
            message="My Tasks could not be retrieved."
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3"
              >
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
                <Skeleton className="h-8 w-28" />
              </div>
            ))}
          </div>
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" />}
            title={
              statusFilter === 'All'
                ? 'No tasks assigned to you'
                : `No tasks in ${statusFilter}`
            }
            description="Adjust the status filter or check back once tasks are assigned to your queue."
            action={
              statusFilter !== 'All' ? (
                <Button variant="secondary" size="sm" onClick={() => setStatusFilter('All')}>
                  Show All Tasks
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-2">
            {filteredTasks.map((task) => {
              const priorityMeta = PRIORITY_META[task.priority];
              const PriorityIcon = priorityMeta.icon;
              const statusMeta = KANBAN_STATUS_META[task.status];

              return (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3.5 transition-colors hover:border-[#363D4E] sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-medium text-[#A1A7B5]">
                        {task.issueKey}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${priorityMeta.textClass}`}
                      >
                        <PriorityIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>{task.priority}</span>
                      </span>
                      <Badge variant="default">{task.projectKey}</Badge>
                    </div>
                    <p className="truncate text-sm font-medium text-[#F4F5F7]">{task.title}</p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="font-mono text-xs tabular-nums text-[#8B92A5]">
                      Due {task.dueDateLabel}
                    </span>

                    <label className="sr-only" htmlFor={`status-${task.id}`}>
                      Change status for {task.issueKey}
                    </label>
                    <select
                      id={`status-${task.id}`}
                      value={task.status}
                      disabled={updateTask.isPending}
                      onChange={(e) => {
                        const next = e.target.value as KanbanStatus;
                        setOptimisticStatuses((prev) => ({
                          ...prev,
                          [task.id]: next,
                        }));
                        void updateTask
                          .mutateAsync({ taskId: task.id, status: next })
                          .catch(() => {
                            setOptimisticStatuses((prev) => {
                              const copy = { ...prev };
                              delete copy[task.id];
                              return copy;
                            });
                          });
                      }}
                      className="h-11 sm:h-8 rounded-md border border-[#262B38] bg-[#181C26] px-2.5 text-xs font-medium text-[#F4F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] disabled:opacity-60"
                      style={{ borderLeftColor: statusMeta.color, borderLeftWidth: '3px' }}
                    >
                      {KANBAN_STATUS_ORDER.map((statusOption) => (
                        <option key={statusOption} value={statusOption}>
                          {statusOption}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
