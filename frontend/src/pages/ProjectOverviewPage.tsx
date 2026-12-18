import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Bug,
  CheckCircle2,
  Edit3,
  Flag,
  FolderGit2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { MilestoneModal } from '@/components/projects/MilestoneModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { useProjectOverview } from '@/hooks/useProjects';
import { apiDelete } from '@/lib/api';
import { setLastActiveProjectId } from '@/lib/projectSession';
import { PROJECT_STATUS_VARIANT } from '@/lib/statusTokens';
import type { ProjectMilestoneItem } from '@/types/project';

function formatRelativeTime(iso: string): string {
  const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function ProjectOverviewPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const qc = useQueryClient();
  const { data, isLoading, isError, refetch } = useProjectOverview(projectId);

  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<ProjectMilestoneItem | null>(null);

  useEffect(() => {
    if (projectId) {
      setLastActiveProjectId(projectId);
    }
  }, [projectId]);

  const deleteMilestone = useMutation({
    mutationFn: (milestoneId: string) => apiDelete(`/api/v1/milestones/${milestoneId}`),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['project', projectId] }),
        qc.invalidateQueries({ queryKey: ['project-milestones', projectId] }),
      ]);
    },
  });

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
        <Skeleton className="h-28 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6">
        <ErrorState
          title="Project could not be loaded"
          message="This project may not exist or you do not have permission to view it."
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  const { project, metrics, milestones, members, recentActivity } = data;
  const canWrite = project.userRole !== 'Viewer';

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      {/* Header Banner */}
      <section className="flex flex-col gap-4 rounded-lg border border-[#262B38] bg-[#11141C] p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs font-medium text-[#A1A7B5]">
              {project.key}
            </span>
            <Badge variant={PROJECT_STATUS_VARIANT[project.status]}>{project.status}</Badge>
            <Badge variant="default">Role: {project.userRole}</Badge>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-[#F4F5F7]">{project.name}</h2>
          <p className="max-w-3xl text-sm text-[#A1A7B5]">
            {project.description || 'No project description provided yet.'}
          </p>
          {project.techStack.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {project.techStack.map((tech) => (
                <span
                  key={tech}
                  className="rounded border border-[#262B38] bg-[#0D1017] px-2 py-0.5 text-xs text-[#CBD5E1]"
                >
                  {tech}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild size="sm">
            <Link to={`/projects/${project.id}/tasks`}>
              <span>Open Kanban Board</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          {project.userRole === 'Owner' || project.userRole === 'Admin' ? (
            <Button variant="secondary" size="sm" asChild>
              <Link to={`/projects/${project.id}/settings`}>Project Settings</Link>
            </Button>
          ) : null}
        </div>
      </section>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#8B92A5]">Completion</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F4F5F7]">
              {metrics.completionPercent}%
            </p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
              <div
                className="h-full rounded-full bg-[#6366F1]"
                style={{ width: `${metrics.completionPercent}%` }}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#8B92A5]">Open Tasks</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#F4F5F7]">
              {metrics.openTasks}
            </p>
            <p className="mt-1 text-xs text-[#8B92A5]">{metrics.totalTasks} total tracked</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#8B92A5]">Completed Tasks</p>
            <div className="mt-1 flex items-center gap-2">
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#10B981]">
                {metrics.completedTasks}
              </p>
              <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
            </div>
            <p className="mt-1 text-xs text-[#8B92A5]">In Done column</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[#8B92A5]">Open Bugs</p>
            <div className="mt-1 flex items-center gap-2">
              <p className="font-mono text-2xl font-semibold tabular-nums text-[#F97316]">
                {metrics.openBugs}
              </p>
              <Bug className="h-4 w-4 text-[#F97316]" />
            </div>
            <p className="mt-1 text-xs text-[#8B92A5]">Active defects</p>
          </CardContent>
        </Card>
      </div>

      {/* Milestones + Sidebar Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Milestones */}
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="h-4 w-4 text-[#6366F1]" />
                <CardTitle>Milestones</CardTitle>
              </div>
              {canWrite ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditingMilestone(null);
                    setMilestoneModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Milestone</span>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {milestones.length === 0 ? (
                <EmptyState
                  icon={<Flag className="h-5 w-5" />}
                  title="No milestones yet"
                  description="Organize upcoming releases and track task completion by milestone."
                  action={
                    canWrite ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditingMilestone(null);
                          setMilestoneModalOpen(true);
                        }}
                      >
                        <Plus className="h-4 w-4" />
                        <span>Create Milestone</span>
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="space-y-3">
                  {milestones.map((ms) => (
                    <div
                      key={ms.id}
                      className="rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-[#F4F5F7]">{ms.title}</h4>
                            <Badge variant={ms.status === 'Completed' ? 'success' : 'primary'}>
                              {ms.status}
                            </Badge>
                          </div>
                          {ms.description ? (
                            <p className="mt-1 text-xs text-[#A1A7B5]">{ms.description}</p>
                          ) : null}
                        </div>

                        {canWrite ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Edit ${ms.title}`}
                              onClick={() => {
                                setEditingMilestone(ms);
                                setMilestoneModalOpen(true);
                              }}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete ${ms.title}`}
                              onClick={() => deleteMilestone.mutate(ms.id)}
                              className="text-[#8B92A5] hover:text-[#EF4444]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#8B92A5]">
                          <span>
                            {ms.dueDate
                              ? `Due ${new Date(ms.dueDate).toLocaleDateString()}`
                              : 'No due date'}
                          </span>
                          <span className="font-mono text-[#F4F5F7]">
                            {ms.completedItems}/{ms.totalItems} done ({ms.progressPercent}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
                          <div
                            className="h-full rounded-full bg-[#10B981]"
                            style={{ width: `${ms.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Activity Feed */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#6366F1]" />
                <CardTitle>Recent Project Activity</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <p className="text-xs text-[#8B92A5]">No recorded activity yet in this project.</p>
              ) : (
                <div className="space-y-2">
                  {recentActivity.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2 text-xs"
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
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Team & Repo Summary */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#6366F1]" />
                <CardTitle>Team Roster ({members.length})</CardTitle>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to={`/projects/${project.id}/team`}>Manage Team</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#F4F5F7]">{m.name}</p>
                    <p className="truncate font-mono text-[11px] text-[#8B92A5]">@{m.username}</p>
                  </div>
                  <Badge variant={m.role === 'Owner' ? 'primary' : 'default'}>{m.role}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-[#38BDF8]" />
                <CardTitle>GitHub Repository</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#A1A7B5]">
              {project.githubRepo ? (
                <p className="font-mono text-[#F4F5F7]">{project.githubRepo}</p>
              ) : (
                <p>No repository linked yet. GitHub connection is scheduled in Phase 7.</p>
              )}
              <Button variant="secondary" size="sm" asChild>
                <Link to={`/projects/${project.id}/devops`}>Open DevOps Center</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <MilestoneModal
        open={milestoneModalOpen}
        onClose={() => {
          setMilestoneModalOpen(false);
          setEditingMilestone(null);
        }}
        projectId={project.id}
        milestone={editingMilestone}
      />
    </div>
  );
}
