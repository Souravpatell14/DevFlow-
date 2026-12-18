import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Bug, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MarkdownEditor } from '@/components/ui/MarkdownEditor';
import { ModalShell } from '@/components/ui/ModalShell';
import { useCreateBug } from '@/hooks/useBugs';
import { useProjectMembers, useProjectMilestones, useProjects } from '@/hooks/useProjects';
import { ApiError } from '@/lib/api';
import { BUG_SEVERITY_ORDER, BUG_STATUS_ORDER } from '@/lib/statusTokens';
import type { BugSeverity, BugStatus } from '@/types/bug';

interface ReportBugModalProps {
  open: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  onCreated?: (bugId: string) => void;
}

function ReportBugForm({
  onClose,
  defaultProjectId,
  onCreated,
}: {
  onClose: () => void;
  defaultProjectId?: string;
  onCreated?: (bugId: string) => void;
}) {
  const { data: projects = [], isLoading: isProjectsLoading } = useProjects();
  const writableProjects = useMemo(
    () => projects.filter((p) => p.userRole !== 'Viewer'),
    [projects]
  );

  const [selectedProjectId, setSelectedProjectId] = useState(defaultProjectId ?? '');
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('High');
  const [status, setStatus] = useState<BugStatus>('Open');
  const [environment, setEnvironment] = useState('');
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');
  const [actualBehavior, setActualBehavior] = useState('');
  const [stackTrace, setStackTrace] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveProjectId =
    defaultProjectId ??
    (writableProjects.some((p) => p.id === selectedProjectId)
      ? selectedProjectId
      : (writableProjects[0]?.id ?? ''));

  const { data: membersData } = useProjectMembers(effectiveProjectId || undefined);
  const { data: milestones = [] } = useProjectMilestones(effectiveProjectId || undefined);
  const createBug = useCreateBug();

  const members = membersData?.members ?? [];
  const hasWritableProject = Boolean(defaultProjectId) || writableProjects.length > 0;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!effectiveProjectId) {
      setErrorMsg('Please select a project.');
      return;
    }

    try {
      const res = await createBug.mutateAsync({
        projectId: effectiveProjectId,
        title: title.trim(),
        severity,
        status,
        environment: environment.trim(),
        stepsToReproduce: stepsToReproduce.trim(),
        expectedBehavior: expectedBehavior.trim(),
        actualBehavior: actualBehavior.trim(),
        stackTrace: stackTrace.trim(),
        assigneeId: assigneeId || null,
        milestoneId: milestoneId || null,
        dueDate: dueDate ? `${dueDate}T00:00:00.000Z` : null,
      });
      onClose();
      onCreated?.(res.bug.id);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to report bug.');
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
          <label htmlFor="bug-project" className="block text-xs font-medium text-[#F4F5F7]">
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
                You do not have write access in any project yet. Create a project or request Member
                access before reporting bugs.
              </span>
            </div>
          ) : (
            <select
              id="bug-project"
              required
              value={effectiveProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value);
                setAssigneeId('');
                setMilestoneId('');
              }}
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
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
        <label htmlFor="bug-title" className="block text-xs font-medium text-[#F4F5F7]">
          Bug Summary <span className="text-[#EF4444]">*</span>
        </label>
        <input
          id="bug-title"
          type="text"
          required
          minLength={2}
          maxLength={180}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Webhook signature validation fails on chunked payloads"
          className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="bug-severity" className="block text-xs font-medium text-[#F4F5F7]">
            Severity
          </label>
          <select
            id="bug-severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as BugSeverity)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
          >
            {BUG_SEVERITY_ORDER.map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bug-status" className="block text-xs font-medium text-[#F4F5F7]">
            Status
          </label>
          <select
            id="bug-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as BugStatus)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
          >
            {BUG_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bug-env" className="block text-xs font-medium text-[#F4F5F7]">
            Environment
          </label>
          <input
            id="bug-env"
            type="text"
            maxLength={300}
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            placeholder="Node 22 / Chrome 131 / Prod"
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="bug-steps" className="block text-xs font-medium text-[#F4F5F7]">
          Steps to Reproduce
        </label>
        <MarkdownEditor
          id="bug-steps"
          value={stepsToReproduce}
          onChange={setStepsToReproduce}
          placeholder="1. Navigate to...\n2. Trigger request..."
          rows={3}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="bug-expected" className="block text-xs font-medium text-[#F4F5F7]">
            Expected Behavior
          </label>
          <textarea
            id="bug-expected"
            rows={2}
            value={expectedBehavior}
            onChange={(e) => setExpectedBehavior(e.target.value)}
            placeholder="Returns 200 OK..."
            className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-2.5 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bug-actual" className="block text-xs font-medium text-[#F4F5F7]">
            Actual Behavior
          </label>
          <textarea
            id="bug-actual"
            rows={2}
            value={actualBehavior}
            onChange={(e) => setActualBehavior(e.target.value)}
            placeholder="Returns 401 Invalid Signature..."
            className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-2.5 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="bug-stack" className="block text-xs font-medium text-[#F4F5F7]">
          Pasted Stack Trace / Error Logs
        </label>
        <textarea
          id="bug-stack"
          rows={4}
          value={stackTrace}
          onChange={(e) => setStackTrace(e.target.value)}
          placeholder="Error: ECONNRESET&#10;    at Server..."
          className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-3 font-mono text-xs text-[#FCA5A5] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="bug-assignee" className="block text-xs font-medium text-[#F4F5F7]">
            Assignee
          </label>
          <select
            id="bug-assignee"
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (@{m.username})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bug-milestone" className="block text-xs font-medium text-[#F4F5F7]">
            Milestone
          </label>
          <select
            id="bug-milestone"
            value={milestoneId}
            onChange={(e) => setMilestoneId(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">No Milestone</option>
            {milestones.map((ms) => (
              <option key={ms.id} value={ms.id}>
                {ms.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bug-due" className="block text-xs font-medium text-[#F4F5F7]">
            Target Fix Date
          </label>
          <input
            id="bug-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-[#262B38] pt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={createBug.isPending || !hasWritableProject}>
          {createBug.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Submitting...</span>
            </>
          ) : (
            <>
              <Bug className="h-4 w-4" />
              <span>Report Bug</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

export function ReportBugModal({
  open,
  onClose,
  defaultProjectId,
  onCreated,
}: ReportBugModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Report Bug"
      subtitle="Log reproduction steps, severity, environment details, and raw stack traces."
      size="md"
    >
      <ReportBugForm
        key={`${defaultProjectId ?? 'global'}-${String(open)}`}
        onClose={onClose}
        defaultProjectId={defaultProjectId}
        onCreated={onCreated}
      />
    </ModalShell>
  );
}
