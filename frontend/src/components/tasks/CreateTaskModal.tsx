import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckSquare, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MarkdownEditor } from '@/components/ui/MarkdownEditor';
import { ModalShell } from '@/components/ui/ModalShell';
import {
  useCreateTask,
  useProjectMembers,
  useProjectMilestones,
  useProjects,
} from '@/hooks/useProjects';
import { ApiError } from '@/lib/api';
import { KANBAN_STATUS_ORDER } from '@/lib/statusTokens';
import type { KanbanStatus, TaskPriority } from '@/types/dashboard';

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  defaultStatus?: KanbanStatus;
  onCreated?: (taskId: string) => void;
}

const PRIORITY_OPTIONS: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low'];

function CreateTaskForm({
  onClose,
  defaultProjectId,
  defaultStatus,
  onCreated,
}: {
  onClose: () => void;
  defaultProjectId?: string;
  defaultStatus: KanbanStatus;
  onCreated?: (taskId: string) => void;
}) {
  const { data: projects = [], isLoading: isProjectsLoading } = useProjects();

  const writableProjects = useMemo(
    () => projects.filter((p) => p.userRole !== 'Viewer'),
    [projects]
  );

  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<KanbanStatus>(defaultStatus);
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [assigneeId, setAssigneeId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [labelInput, setLabelInput] = useState('');
  const [labels, setLabels] = useState<string[]>([]);
  const [dueDate, setDueDate] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveProjectId =
    defaultProjectId ??
    (writableProjects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : (writableProjects[0]?.id ?? ''));

  const { data: membersData } = useProjectMembers(effectiveProjectId || undefined);
  const { data: milestones = [] } = useProjectMilestones(effectiveProjectId || undefined);
  const createTask = useCreateTask();

  const members = membersData?.members ?? [];
  const hasWritableProject = Boolean(defaultProjectId) || writableProjects.length > 0;

  function addLabel(raw: string) {
    const clean = raw.trim();
    if (!clean || labels.includes(clean) || labels.length >= 10) return;
    setLabels((prev) => [...prev, clean]);
    setLabelInput('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!effectiveProjectId) {
      setErrorMsg('Please select a project.');
      return;
    }

    const pendingLabel = labelInput.trim();
    const finalLabels =
      pendingLabel && !labels.includes(pendingLabel)
        ? [...labels, pendingLabel].slice(0, 10)
        : labels;

    try {
      const res = await createTask.mutateAsync({
        projectId: effectiveProjectId,
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        labels: finalLabels,
        assigneeId: assigneeId || null,
        milestoneId: milestoneId || null,
        dueDate: dueDate ? `${dueDate}T00:00:00.000Z` : null,
      });
      onClose();
      onCreated?.(res.task.id);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to create task. Please try again.');
      }
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      ) : null}

      {!defaultProjectId ? (
        <div className="space-y-1.5">
          <label htmlFor="task-project" className="block text-xs font-medium text-[#F4F5F7]">
            Project <span className="text-[#EF4444]">*</span>
          </label>
          {isProjectsLoading ? (
            <div className="flex h-10 items-center gap-2 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-xs text-[#8B92A5]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading writable projects...</span>
            </div>
          ) : writableProjects.length === 0 ? (
            <div className="flex items-start gap-2.5 rounded-[6px] border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs text-[#FCD34D]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                You do not have write access in any project yet. Create a new project or ask an
                Owner/Admin to grant you Member permissions.
              </span>
            </div>
          ) : (
            <select
              id="task-project"
              required
              value={effectiveProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setAssigneeId('');
                setMilestoneId('');
              }}
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
            >
              {writableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.key} — {project.name}
                </option>
              ))}
            </select>
          )}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="task-title" className="block text-xs font-medium text-[#F4F5F7]">
          Task Title <span className="text-[#EF4444]">*</span>
        </label>
        <input
          id="task-title"
          type="text"
          required
          minLength={2}
          maxLength={180}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Implement OAuth PKCE callback validation"
          className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="task-description" className="block text-xs font-medium text-[#F4F5F7]">
          Description
        </label>
        <MarkdownEditor
          id="task-description"
          value={description}
          onChange={setDescription}
          placeholder="Describe acceptance notes, code references, or edge cases..."
          rows={4}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="task-status" className="block text-xs font-medium text-[#F4F5F7]">
            Status
          </label>
          <select
            id="task-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as KanbanStatus)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          >
            {KANBAN_STATUS_ORDER.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-priority" className="block text-xs font-medium text-[#F4F5F7]">
            Priority
          </label>
          <select
            id="task-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          >
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-assignee" className="block text-xs font-medium text-[#F4F5F7]">
            Assignee
          </label>
          <select
            id="task-assignee"
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="">Unassigned</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name} (@{member.username})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-milestone" className="block text-xs font-medium text-[#F4F5F7]">
            Milestone
          </label>
          <select
            id="task-milestone"
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="task-labels" className="block text-xs font-medium text-[#F4F5F7]">
            Labels
          </label>
          <div className="flex gap-2">
            <input
              id="task-labels"
              type="text"
              value={labelInput}
              onChange={(e) => setLabelInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addLabel(labelInput);
                }
              }}
              placeholder="frontend, auth..."
              className="h-10 flex-1 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
            />
            <Button type="button" variant="secondary" size="sm" onClick={() => addLabel(labelInput)}>
              Add
            </Button>
          </div>
          {labels.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {labels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 text-[11px] text-[#CBD5E1]"
                >
                  {lbl}
                  <button
                    type="button"
                    aria-label={`Remove ${lbl}`}
                    onClick={() => setLabels((prev) => prev.filter((item) => item !== lbl))}
                    className="cursor-pointer text-[#8B92A5] hover:text-[#F4F5F7]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="task-due" className="block text-xs font-medium text-[#F4F5F7]">
            Due Date
          </label>
          <input
            id="task-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-[#262B38] pt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={createTask.isPending || !hasWritableProject}>
          {createTask.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating...</span>
            </>
          ) : (
            <>
              <CheckSquare className="h-4 w-4" />
              <span>Create Task</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

export function CreateTaskModal({
  open,
  onClose,
  defaultProjectId,
  defaultStatus = 'To Do',
  onCreated,
}: CreateTaskModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Create Task"
      subtitle="Add a tracked task to your Kanban workflow with priority, milestone, and labels."
      size="md"
    >
      <CreateTaskForm
        key={`${defaultProjectId ?? 'global'}-${defaultStatus}-${String(open)}`}
        onClose={onClose}
        defaultProjectId={defaultProjectId}
        defaultStatus={defaultStatus}
        onCreated={onCreated}
      />
    </ModalShell>
  );
}
