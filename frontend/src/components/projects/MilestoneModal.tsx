import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Flag, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalShell } from '@/components/ui/ModalShell';
import { ApiError, apiPatch, apiPost } from '@/lib/api';
import type { ProjectMilestoneItem } from '@/types/project';

interface MilestoneModalProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  milestone?: ProjectMilestoneItem | null;
}

function MilestoneForm({
  onClose,
  projectId,
  milestone,
}: {
  onClose: () => void;
  projectId: string;
  milestone?: ProjectMilestoneItem | null;
}) {
  const qc = useQueryClient();
  const isEditing = Boolean(milestone);

  const [title, setTitle] = useState(milestone?.title ?? '');
  const [description, setDescription] = useState(milestone?.description ?? '');
  const [dueDate, setDueDate] = useState(
    milestone?.dueDate ? milestone.dueDate.slice(0, 10) : ''
  );
  const [status, setStatus] = useState<'Active' | 'Completed'>(milestone?.status ?? 'Active');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate ? `${dueDate}T00:00:00.000Z` : null,
        status,
      };
      if (milestone) {
        return apiPatch(`/api/v1/milestones/${milestone.id}`, payload);
      }
      return apiPost(`/api/v1/projects/${projectId}/milestones`, payload);
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
        qc.invalidateQueries({ queryKey: ['project-milestones', projectId] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Unable to save milestone. Please try again.');
      }
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (title.trim().length < 2) {
      setErrorMsg('Milestone title must be at least 2 characters.');
      return;
    }
    mutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="milestone-title" className="block text-xs font-medium text-[#F4F5F7]">
          Title <span className="text-[#EF4444]">*</span>
        </label>
        <input
          id="milestone-title"
          type="text"
          required
          minLength={2}
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="v1.0 Launch Readiness"
          className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="milestone-desc" className="block text-xs font-medium text-[#F4F5F7]">
          Description
        </label>
        <textarea
          id="milestone-desc"
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Target release criteria or sprint objectives..."
          className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="milestone-due" className="block text-xs font-medium text-[#F4F5F7]">
            Due Date
          </label>
          <input
            id="milestone-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="milestone-status" className="block text-xs font-medium text-[#F4F5F7]">
            Status
          </label>
          <select
            id="milestone-status"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Active' | 'Completed')}
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
          >
            <option value="Active">Active</option>
            <option value="Completed">Completed</option>
          </select>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-[#262B38] pt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Saving...</span>
            </>
          ) : (
            <>
              <Flag className="h-4 w-4" />
              <span>{isEditing ? 'Save Changes' : 'Create Milestone'}</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

export function MilestoneModal({ open, onClose, projectId, milestone }: MilestoneModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={milestone ? 'Edit Milestone' : 'Create Milestone'}
      subtitle="Group sprint deliverables and track completion percentage automatically."
      size="sm"
    >
      <MilestoneForm
        key={`${milestone?.id ?? 'new'}-${String(open)}`}
        onClose={onClose}
        projectId={projectId}
        milestone={milestone}
      />
    </ModalShell>
  );
}
