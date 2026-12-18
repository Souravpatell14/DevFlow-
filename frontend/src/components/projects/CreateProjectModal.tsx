import { useState, type FormEvent } from 'react';
import { FolderPlus, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModalShell } from '@/components/ui/ModalShell';
import { useCreateProject } from '@/hooks/useProjects';
import { ApiError } from '@/lib/api';
import type { ProjectStatus } from '@/types/dashboard';
import type { ProjectListItem } from '@/types/project';

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (project: ProjectListItem) => void;
}

function suggestProjectKey(name: string): string {
  const letters = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!letters) return '';
  const startsWithLetter = /^[A-Z]/.test(letters) ? letters : `P${letters}`;
  return startsWithLetter.slice(0, 6);
}

export function CreateProjectModal({ open, onClose, onCreated }: CreateProjectModalProps) {
  const createProject = useCreateProject();

  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [techInput, setTechInput] = useState('');
  const [techStack, setTechStack] = useState<string[]>([]);
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  function resetForm() {
    setName('');
    setKey('');
    setKeyManuallyEdited(false);
    setDescription('');
    setTechInput('');
    setTechStack([]);
    setStatus('Active');
    setErrorMsg(null);
    setKeyError(null);
  }

  function handleClose() {
    resetForm();
    onClose();
  }

  function addTechTag(raw: string) {
    const clean = raw.trim();
    if (!clean || techStack.includes(clean) || techStack.length >= 12) return;
    setTechStack((prev) => [...prev, clean]);
    setTechInput('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setKeyError(null);

    const normalizedKey = key.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9]{1,7}$/.test(normalizedKey)) {
      setKeyError('Key must be 2–8 uppercase characters starting with a letter (e.g. DF, API2).');
      return;
    }

    const pendingTag = techInput.trim();
    const finalStack =
      pendingTag && !techStack.includes(pendingTag)
        ? [...techStack, pendingTag].slice(0, 12)
        : techStack;

    try {
      const res = await createProject.mutateAsync({
        name: name.trim(),
        key: normalizedKey,
        description: description.trim(),
        techStack: finalStack,
        status,
      });
      resetForm();
      onClose();
      onCreated?.(res.project);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setKeyError(err.message);
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg('Unable to create project. Please try again.');
      }
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="Create Project"
      subtitle="Initialize a new DevFlow workspace repository with atomic issue numbering."
      size="md"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="project-name" className="block text-xs font-medium text-[#F4F5F7]">
              Project Name <span className="text-[#EF4444]">*</span>
            </label>
            <input
              id="project-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!keyManuallyEdited) {
                  setKey(suggestProjectKey(nextName));
                }
              }}
              placeholder="DevFlow Core API"
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="project-key" className="block text-xs font-medium text-[#F4F5F7]">
              Issue Key <span className="text-[#EF4444]">*</span>
            </label>
            <input
              id="project-key"
              type="text"
              required
              minLength={2}
              maxLength={8}
              value={key}
              onChange={(e) => {
                setKeyManuallyEdited(true);
                setKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                setKeyError(null);
              }}
              placeholder="DF"
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 font-mono text-sm uppercase text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
            />
          </div>
        </div>

        {keyError ? <p className="text-xs text-[#FCA5A5]">{keyError}</p> : null}

        <div className="space-y-1.5">
          <label htmlFor="project-desc" className="block text-xs font-medium text-[#F4F5F7]">
            Description
          </label>
          <textarea
            id="project-desc"
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope, goals, and key services owned by this project..."
            className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="project-tech" className="block text-xs font-medium text-[#F4F5F7]">
              Tech Stack Tags
            </label>
            <div className="flex gap-2">
              <input
                id="project-tech"
                type="text"
                value={techInput}
                onChange={(e) => setTechInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTechTag(techInput);
                  }
                }}
                placeholder="React, Node.js, PGlite..."
                className="h-10 flex-1 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => addTechTag(techInput)}
              >
                Add
              </Button>
            </div>
            {techStack.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {techStack.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 text-[11px] text-[#CBD5E1]"
                  >
                    {tag}
                    <button
                      type="button"
                      aria-label={`Remove ${tag}`}
                      onClick={() => setTechStack((prev) => prev.filter((item) => item !== tag))}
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
            <label htmlFor="project-status" className="block text-xs font-medium text-[#F4F5F7]">
              Initial Status
            </label>
            <select
              id="project-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
            >
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#262B38] pt-4">
          <Button type="button" variant="ghost" onClick={handleClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={createProject.isPending}>
            {createProject.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating...</span>
              </>
            ) : (
              <>
                <FolderPlus className="h-4 w-4" />
                <span>Create Project</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
