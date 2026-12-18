import { useState } from 'react';
import { Bug, FolderKanban, Plus, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { useProjects } from '@/hooks/useProjects';
import { setLastActiveProjectId } from '@/lib/projectSession';
import { PROJECT_STATUS_VARIANT } from '@/lib/statusTokens';

const STATUS_FILTERS = ['All', 'Active', 'On Hold', 'Archived'] as const;

export function ProjectsPage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [createOpen, setCreateOpen] = useState(false);

  const { data: projects = [], isLoading, isError, refetch } = useProjects({
    status: statusFilter,
    q: search,
  });

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Projects</h2>
          <p className="text-sm text-[#A1A7B5]">
            Workspaces, milestones, and team permissions you belong to.
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)} className="min-h-[44px] sm:min-h-[36px]">
          <Plus className="h-4 w-4" />
          <span>New Project</span>
        </Button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[#262B38] bg-[#11141C] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B92A5]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name or key..."
            className="h-10 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] pl-9 pr-3 text-sm text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Project status filter">
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(st)}
                className={`min-h-[40px] cursor-pointer rounded-md border px-3 text-xs font-medium transition-colors sm:min-h-[32px] ${
                  active
                    ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
                    : 'border-[#262B38] bg-[#181C26] text-[#A1A7B5] hover:border-[#363D4E] hover:text-[#F4F5F7]'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>

      {isError ? (
        <ErrorState
          title="Unable to load projects"
          message="There was a problem loading your accessible projects."
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx}>
              <CardContent className="space-y-4 p-5">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-5 w-5" />}
          title={search || statusFilter !== 'All' ? 'No matching projects' : 'No projects yet'}
          description={
            search || statusFilter !== 'All'
              ? 'Try clearing your search query or switching the status filter.'
              : 'Create your first DevFlow project to track tasks, milestones, and team members.'
          }
          action={
            search || statusFilter !== 'All' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('All');
                }}
              >
                Clear Filters
              </Button>
            ) : (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>Create First Project</span>
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}/overview`}
              onClick={() => setLastActiveProjectId(project.id)}
              className="group block rounded-lg border border-[#262B38] bg-[#11141C] p-5 transition-colors hover:border-[#363D4E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs font-medium text-[#A1A7B5]">
                    {project.key}
                  </span>
                  <Badge variant={PROJECT_STATUS_VARIANT[project.status]}>{project.status}</Badge>
                </div>
                <Badge variant="default">{project.userRole}</Badge>
              </div>

              <h3 className="truncate text-[16px] font-semibold text-[#F4F5F7] group-hover:text-[#818CF8]">
                {project.name}
              </h3>

              <p className="mt-1 line-clamp-2 min-h-[36px] text-xs leading-[18px] text-[#A1A7B5]">
                {project.description || 'No project description yet.'}
              </p>

              {project.techStack.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {project.techStack.slice(0, 4).map((tech) => (
                    <span
                      key={tech}
                      className="rounded border border-[#262B38] bg-[#0D1017] px-2 py-0.5 text-[11px] text-[#A1A7B5]"
                    >
                      {tech}
                    </span>
                  ))}
                  {project.techStack.length > 4 ? (
                    <span className="px-1 text-[11px] text-[#8B92A5]">
                      +{project.techStack.length - 4}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8B92A5]">Task Progress</span>
                  <span className="font-mono text-[#F4F5F7]">
                    {project.completedTasks}/{project.totalTasks} ({project.progressPercent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]">
                  <div
                    className="h-full rounded-full bg-[#6366F1] transition-all"
                    style={{ width: `${project.progressPercent}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#1B1F2B] pt-3 text-xs text-[#8B92A5]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>{project.memberCount} members</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Bug className="h-3.5 w-3.5 text-[#F97316]" />
                  <span>{project.openBugs} open bugs</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateProjectModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
