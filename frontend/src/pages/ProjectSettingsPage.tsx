import { useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Save, ShieldAlert, Trash2, X } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-panels';
import { useDeleteProject, useProjectOverview, useUpdateProject } from '@/hooks/useProjects';
import { ApiError } from '@/lib/api';
import { setLastActiveProjectId } from '@/lib/projectSession';
import type { ProjectStatus } from '@/types/dashboard';
import type { ProjectOverviewResponse } from '@/types/project';

function ProjectSettingsContent({
  project,
}: {
  project: ProjectOverviewResponse['project'];
}) {
  const navigate = useNavigate();
  const updateProject = useUpdateProject(project.id);
  const deleteProject = useDeleteProject(project.id);

  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [techInput, setTechInput] = useState('');
  const [techStack, setTechStack] = useState<string[]>(project.techStack);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteConfirmKey, setDeleteConfirmKey] = useState('');

  const isAdmin = project.userRole === 'Owner' || project.userRole === 'Admin';

  if (!isAdmin) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#EF4444]/35 bg-[#EF4444]/10 text-[#EF4444]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#F4F5F7]">403 — Access Restricted</h2>
          <p className="text-sm text-[#A1A7B5]">
            Only project Owners and Admins can modify project settings or archive/delete this
            workspace.
          </p>
        </div>
        <Button variant="secondary" asChild>
          <Link to={`/projects/${project.id}/overview`}>Return to Project Overview</Link>
        </Button>
      </div>
    );
  }

  function addTechTag(raw: string) {
    const clean = raw.trim();
    if (!clean || techStack.includes(clean) || techStack.length >= 12) return;
    setTechStack((prev) => [...prev, clean]);
    setTechInput('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaveNotice(null);
    setErrorMsg(null);
    try {
      await updateProject.mutateAsync({
        name: name.trim(),
        description: description.trim(),
        status,
        techStack,
      });
      setSaveNotice('Project settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to save settings.');
    }
  }

  async function handleDelete() {
    if (deleteConfirmKey.trim().toUpperCase() !== project.key) return;
    try {
      await deleteProject.mutateAsync();
      navigate('/projects', { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to delete project.');
    }
  }

  return (
    <div className="mx-auto w-full max-w-[900px] space-y-6 p-4 md:p-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Project Settings</h2>
        <p className="text-sm text-[#A1A7B5]">
          Manage metadata, lifecycle status, and permanent deletion for{' '}
          <span className="font-mono text-[#F4F5F7]">{project.key}</span>.
        </p>
      </div>

      {saveNotice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#6EE7B7]"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{saveNotice}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-md border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>General Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="settings-name" className="block text-xs font-medium text-[#F4F5F7]">
                  Project Name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="settings-status" className="block text-xs font-medium text-[#F4F5F7]">
                  Status
                </label>
                <select
                  id="settings-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                  className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
                >
                  <option value="Active">Active</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-desc" className="block text-xs font-medium text-[#F4F5F7]">
                Description
              </label>
              <textarea
                id="settings-desc"
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full resize-y rounded-[6px] border border-[#262B38] bg-[#0D1017] p-3 text-sm text-[#F4F5F7] focus:border-[#6366F1] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="settings-tech" className="block text-xs font-medium text-[#F4F5F7]">
                Tech Stack
              </label>
              <div className="flex gap-2">
                <input
                  id="settings-tech"
                  type="text"
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTechTag(techInput);
                    }
                  }}
                  placeholder="Add stack tag..."
                  className="h-10 flex-1 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-3 text-sm text-[#F4F5F7]"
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
                      className="inline-flex items-center gap-1 rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 text-xs text-[#CBD5E1]"
                    >
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove ${tag}`}
                        onClick={() => setTechStack((prev) => prev.filter((t) => t !== tag))}
                        className="cursor-pointer text-[#8B92A5] hover:text-[#F4F5F7]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" disabled={updateProject.isPending}>
                {updateProject.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Save Changes</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-[#EF4444]/35">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#FCA5A5]">
            <AlertTriangle className="h-4 w-4" />
            <CardTitle className="text-[#FCA5A5]">Danger Zone</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-xs leading-5 text-[#A1A7B5]">
            Deleting <span className="font-semibold text-[#F4F5F7]">{project.name}</span>{' '}
            permanently removes all tasks, subtasks, milestones, comments, and activity records. Type{' '}
            <span className="font-mono font-semibold text-[#F4F5F7]">{project.key}</span> to confirm.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={deleteConfirmKey}
              onChange={(e) => setDeleteConfirmKey(e.target.value.toUpperCase())}
              placeholder={`Type ${project.key}`}
              className="h-10 rounded-[6px] border border-[#EF4444]/35 bg-[#0D1017] px-3 font-mono text-sm uppercase text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#EF4444] focus:outline-none sm:w-48"
            />
            <Button
              variant="destructive"
              disabled={
                deleteProject.isPending || deleteConfirmKey.trim().toUpperCase() !== project.key
              }
              onClick={() => void handleDelete()}
            >
              {deleteProject.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Project Permanently</span>
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function ProjectSettingsPage() {
  const { projectId } = useParams<{ projectId: string }>();

  useEffect(() => {
    if (projectId) setLastActiveProjectId(projectId);
  }, [projectId]);

  const { data, isLoading, isError, refetch } = useProjectOverview(projectId);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[900px] space-y-6 p-4 md:p-6">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-[900px] p-4 md:p-6">
        <ErrorState
          title="Unable to load project settings"
          message="This project could not be loaded."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return <ProjectSettingsContent key={data.project.id} project={data.project} />;
}
