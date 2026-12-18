import { useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  AlertCircle,
  Columns3,
  List,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CreateTaskModal } from '@/components/tasks/CreateTaskModal';
import { TaskDetailDrawer } from '@/components/tasks/TaskDetailDrawer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import {
  useProjectMembers,
  useProjectMilestones,
  useProjectTasks,
  useUpdateTask,
} from '@/hooks/useProjects';
import { setLastActiveProjectId } from '@/lib/projectSession';
import {
  KANBAN_STATUS_META,
  KANBAN_STATUS_ORDER,
  PRIORITY_META,
} from '@/lib/statusTokens';
import type { KanbanStatus } from '@/types/dashboard';
import type { TaskListItem } from '@/types/project';

function TaskCardContent({
  task,
  compactLabels = false,
}: {
  task: TaskListItem;
  compactLabels?: boolean;
}) {
  const priorityMeta = PRIORITY_META[task.priority];
  const PriorityIcon = priorityMeta.icon;
  const maxLabels = compactLabels ? 2 : 3;
  const visibleLabels = task.labels.slice(0, maxLabels);
  const extraCount = task.labels.length - visibleLabels.length;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-mono font-medium text-[#A1A7B5]">{task.issueKey}</span>
        <span className={`inline-flex items-center gap-1 font-medium ${priorityMeta.textClass}`}>
          <PriorityIcon className="h-3.5 w-3.5" />
          <span>{task.priority}</span>
        </span>
      </div>

      <p className="line-clamp-2 text-[13px] font-medium leading-[18px] text-[#F4F5F7]">
        {task.title}
      </p>

      {visibleLabels.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {visibleLabels.map((lbl) => (
            <span
              key={lbl}
              className="rounded border border-[#262B38] bg-[#0D1017] px-1.5 py-0.5 text-[11px] text-[#A1A7B5]"
            >
              {lbl}
            </span>
          ))}
          {extraCount > 0 ? (
            <span className="px-1 text-[11px] text-[#8B92A5]">+{extraCount}</span>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[#8B92A5]">
        <span>
          {task.assignee ? (
            <span className="font-mono text-[#CBD5E1]">@{task.assignee.username}</span>
          ) : (
            'Unassigned'
          )}
        </span>
        <div className="flex items-center gap-2 font-mono">
          {task.subtaskCount > 0 ? (
            <span>
              {task.completedSubtaskCount}/{task.subtaskCount}
            </span>
          ) : null}
          {task.dueDate ? <span>{new Date(task.dueDate).toLocaleDateString()}</span> : null}
        </div>
      </div>
    </div>
  );
}

function DraggableKanbanCard({
  task,
  disabled,
  onSelect,
}: {
  task: TaskListItem;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled,
    data: { task },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onSelect(task.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(task.id);
        }
      }}
      className={`rounded-lg border border-[#262B38] bg-[#181C26] p-3 text-left transition-colors hover:border-[#363D4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1] ${
        disabled ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      } ${isDragging ? 'opacity-35' : ''}`}
    >
      <TaskCardContent task={task} />
    </div>
  );
}

function DroppableKanbanColumn({
  status,
  tasks,
  canWrite,
  onQuickAdd,
  onSelectTask,
}: {
  status: KanbanStatus;
  tasks: TaskListItem[];
  canWrite: boolean;
  onQuickAdd: (status: KanbanStatus) => void;
  onSelectTask: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = KANBAN_STATUS_META[status];

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[280px] shrink-0 flex-col rounded-lg border bg-[#11141C] transition-colors lg:w-auto lg:min-w-[235px] lg:flex-1 ${
        isOver ? 'border-[#6366F1] bg-[#11141C]/90' : 'border-[#262B38]'
      }`}
    >
      <div
        className="flex items-center justify-between border-b border-[#262B38] px-3 py-2.5"
        style={{ borderTop: `2px solid ${meta.color}`, borderTopLeftRadius: '0.5rem', borderTopRightRadius: '0.5rem' }}
      >
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#F4F5F7]">
            {status}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          <span className="rounded bg-[#181C26] px-1.5 py-0.5 font-mono text-[11px] text-[#A1A7B5]">
            {tasks.length}
          </span>
          {canWrite ? (
            <button
              type="button"
              aria-label={`Add task to ${status}`}
              onClick={() => onQuickAdd(status)}
              className="cursor-pointer rounded p-1 text-[#8B92A5] hover:bg-[#181C26] hover:text-[#F4F5F7]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-2.5 p-2.5 min-h-[260px]">
        {tasks.length === 0 ? (
          <div className="flex h-24 items-center justify-center rounded-md border border-dashed border-[#262B38] px-3 text-center text-[11px] text-[#6E7585]">
            Drop tasks here
          </div>
        ) : (
          tasks.map((task) => (
            <DraggableKanbanCard
              key={task.id}
              task={task}
              disabled={!canWrite}
              onSelect={onSelectTask}
            />
          ))
        )}
      </div>
    </div>
  );
}

export function TasksPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [mobileStatusTab, setMobileStatusTab] = useState<KanbanStatus>('To Do');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [milestoneFilter, setMilestoneFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [createStatus, setCreateStatus] = useState<KanbanStatus>('To Do');
  const [activeDragId, setActiveDragId] = useState<string | null>(null);

  useEffect(() => {
    if (projectId) setLastActiveProjectId(projectId);
  }, [projectId]);

  const { data, isLoading, isError, refetch } = useProjectTasks(projectId, {
    q: search || undefined,
    priority: priorityFilter || undefined,
    assigneeId: assigneeFilter || undefined,
    milestoneId: milestoneFilter || undefined,
  });

  const { data: membersData } = useProjectMembers(projectId);
  const { data: milestones = [] } = useProjectMilestones(projectId);
  const updateTask = useUpdateTask();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  );

  const selectedTaskId = searchParams.get('taskId');
  const tasks = useMemo(() => data?.tasks ?? [], [data]);
  const canWrite = data ? data.userRole !== 'Viewer' : false;
  const hasFilters = Boolean(search || priorityFilter || assigneeFilter || milestoneFilter);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<KanbanStatus, TaskListItem[]> = {
      Backlog: [],
      'To Do': [],
      'In Progress': [],
      'In Review': [],
      Done: [],
    };
    for (const task of tasks) {
      grouped[task.status].push(task);
    }
    return grouped;
  }, [tasks]);

  const activeDragTask = useMemo(
    () => tasks.find((t) => t.id === activeDragId) ?? null,
    [tasks, activeDragId]
  );

  function openTaskDrawer(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('taskId', id);
    setSearchParams(next);
  }

  function closeTaskDrawer() {
    const next = new URLSearchParams(searchParams);
    next.delete('taskId');
    setSearchParams(next);
  }

  function clearAllFilters() {
    setSearch('');
    setPriorityFilter('');
    setAssigneeFilter('');
    setMilestoneFilter('');
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveDragId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || !canWrite) return;

    const targetStatus = String(over.id) as KanbanStatus;
    if (!KANBAN_STATUS_ORDER.includes(targetStatus)) return;

    const task = tasks.find((t) => t.id === String(active.id));
    if (!task || task.status === targetStatus) return;

    void updateTask.mutateAsync({ taskId: task.id, status: targetStatus });
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 p-4 md:p-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Tasks & Board</h2>
          <p className="text-xs text-[#A1A7B5]">
            Drag cards across the 5 workflow stages or switch to the dense List view.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#262B38] bg-[#11141C] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded px-3 text-xs font-medium ${
                viewMode === 'board'
                  ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                  : 'text-[#A1A7B5] hover:text-[#F4F5F7]'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded px-3 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-[#6366F1]/18 text-[#F4F5F7]'
                  : 'text-[#A1A7B5] hover:text-[#F4F5F7]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>List</span>
            </button>
          </div>

          {canWrite ? (
            <Button
              onClick={() => {
                setCreateStatus('To Do');
                setCreateOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              <Plus className="h-4 w-4" />
              <span>New Task</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#262B38] bg-[#11141C] p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B92A5]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search issue key or title..."
            className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] pl-9 pr-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="hidden h-4 w-4 text-[#8B92A5] sm:block" />
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Filter by assignee"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">All Assignees</option>
            {(membersData?.members ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                @{m.username}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by milestone"
            value={milestoneFilter}
            onChange={(e) => setMilestoneFilter(e.target.value)}
            className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">All Milestones</option>
            {milestones.map((ms) => (
              <option key={ms.id} value={ms.id}>
                {ms.title}
              </option>
            ))}
          </select>

          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearAllFilters}>
              Clear All
            </Button>
          ) : null}
        </div>
      </div>

      {data && data.userRole === 'Viewer' ? (
        <div className="flex items-center gap-2 rounded-lg border border-[#262B38] bg-[#11141C] px-4 py-2.5 text-xs text-[#A1A7B5]">
          <AlertCircle className="h-4 w-4 text-[#8B92A5]" />
          <span>You have Viewer access on this project. Task status drag and editing are disabled.</span>
        </div>
      ) : null}

      {/* Content */}
      {isError ? (
        <ErrorState
          title="Unable to load tasks"
          message="There was a problem fetching tasks for this project."
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-full rounded-lg" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Columns3 className="h-5 w-5" />}
          title={hasFilters ? 'No matching tasks' : 'No tasks in this project'}
          description={
            hasFilters
              ? 'No tasks match your active search or dropdown filters.'
              : 'Create the first task to populate your 5-stage Kanban workflow.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                Clear All Filters
              </Button>
            ) : canWrite ? (
              <Button
                size="sm"
                onClick={() => {
                  setCreateStatus('To Do');
                  setCreateOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Create First Task</span>
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === 'board' ? (
        <>
          {/* Tablet & Desktop 5-Column Kanban */}
          <div className="hidden md:block">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="flex gap-3 overflow-x-auto pb-2">
                {KANBAN_STATUS_ORDER.map((status) => (
                  <DroppableKanbanColumn
                    key={status}
                    status={status}
                    tasks={tasksByStatus[status]}
                    canWrite={canWrite}
                    onQuickAdd={(st) => {
                      setCreateStatus(st);
                      setCreateOpen(true);
                    }}
                    onSelectTask={openTaskDrawer}
                  />
                ))}
              </div>
              <DragOverlay>
                {activeDragTask ? (
                  <div className="w-[260px] rounded-lg border border-[#6366F1] bg-[#181C26] p-3 shadow-2xl">
                    <TaskCardContent task={activeDragTask} />
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>

          {/* Mobile Single-Column Status Switcher */}
          <div className="space-y-3 md:hidden">
            <div
              role="tablist"
              aria-label="Kanban column status tabs"
              className="flex gap-1.5 overflow-x-auto pb-1"
            >
              {KANBAN_STATUS_ORDER.map((status) => {
                const active = mobileStatusTab === status;
                return (
                  <button
                    key={status}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMobileStatusTab(status)}
                    className={`min-h-[44px] shrink-0 cursor-pointer rounded-md border px-3 text-xs font-medium ${
                      active
                        ? 'border-[#6366F1]/50 bg-[#6366F1]/16 text-[#F4F5F7]'
                        : 'border-[#262B38] bg-[#11141C] text-[#A1A7B5]'
                    }`}
                  >
                    {status} ({tasksByStatus[status].length})
                  </button>
                );
              })}
            </div>

            {tasksByStatus[mobileStatusTab].length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#262B38] bg-[#11141C] p-6 text-center text-xs text-[#8B92A5]">
                No tasks currently in {mobileStatusTab}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {tasksByStatus[mobileStatusTab].map((task) => (
                  <div
                    key={task.id}
                    className="space-y-2.5 rounded-lg border border-[#262B38] bg-[#181C26] p-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => openTaskDrawer(task.id)}
                      className="block w-full cursor-pointer text-left"
                    >
                      <TaskCardContent task={task} compactLabels />
                    </button>

                    {canWrite ? (
                      <div className="border-t border-[#262B38] pt-2">
                        <select
                          aria-label={`Move ${task.issueKey} status`}
                          value={task.status}
                          onChange={(e) =>
                            void updateTask.mutateAsync({
                              taskId: task.id,
                              status: e.target.value as KanbanStatus,
                            })
                          }
                          className="h-11 w-full rounded-[6px] border border-[#262B38] bg-[#11141C] px-3 text-xs font-medium text-[#F4F5F7]"
                        >
                          {KANBAN_STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>
                              Status: {s}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : (
        /* Dense List View */
        <div className="overflow-x-auto rounded-lg border border-[#262B38] bg-[#11141C]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#262B38] bg-[#181C26] text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]">
              <tr>
                <th className="px-4 py-3">Key</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B1F2B]">
              {tasks.map((task) => {
                const statusMeta = KANBAN_STATUS_META[task.status];
                const priorityMeta = PRIORITY_META[task.priority];
                const PriorityIcon = priorityMeta.icon;

                return (
                  <tr
                    key={task.id}
                    onClick={() => openTaskDrawer(task.id)}
                    className="cursor-pointer transition-colors hover:bg-[#181C26]/70"
                  >
                    <td className="px-4 py-3 font-mono text-[#A1A7B5]">{task.issueKey}</td>
                    <td className="px-4 py-3 font-medium text-[#F4F5F7]">{task.title}</td>
                    <td className="px-4 py-3">
                      <Badge variant={statusMeta.badgeVariant}>{task.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 ${priorityMeta.textClass}`}>
                        <PriorityIcon className="h-3.5 w-3.5" />
                        <span>{task.priority}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#CBD5E1]">
                      {task.assignee ? `@${task.assignee.username}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#8B92A5]">
                      {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {projectId ? (
        <CreateTaskModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          defaultProjectId={projectId}
          defaultStatus={createStatus}
          onCreated={(id) => openTaskDrawer(id)}
        />
      ) : null}

      <TaskDetailDrawer taskId={selectedTaskId} onClose={closeTaskDrawer} />
    </div>
  );
}
