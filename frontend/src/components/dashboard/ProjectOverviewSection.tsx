import { ArrowUpRight, FolderKanban, GitBranch } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { CI_STATUS_META, PROJECT_STATUS_VARIANT } from '@/lib/statusTokens';
import type { ProjectOverviewItem } from '@/types/dashboard';

interface ProjectOverviewSectionProps {
  projects?: ProjectOverviewItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export function ProjectOverviewSection({
  projects,
  isLoading,
  isError,
  onRetry,
}: ProjectOverviewSectionProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <FolderKanban className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
          <CardTitle>Project Overview</CardTitle>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/projects">
            <span>View all</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent>
        {isError ? (
          <ErrorState
            title="Could not load projects"
            message="Project overview cards failed to render."
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="rounded-lg border border-[#262B38] bg-[#0D1017] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-5 w-14" />
                  <Skeleton className="h-5 w-16" />
                </div>
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-2 w-full rounded-full" />
                <div className="flex justify-between pt-1">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-20" />
                </div>
              </div>
            ))}
          </div>
        ) : !projects || projects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" />}
            title="No projects yet"
            description="Create a project to start tracking tasks, bugs, and GitHub CI/CD pipelines."
            action={
              <Button variant="default" size="sm" asChild>
                <Link to="/projects">Explore Projects</Link>
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => {
              const ciMeta = CI_STATUS_META[project.ciStatus];
              const CiIcon = ciMeta.icon;
              return (
                <article
                  key={project.id}
                  className="flex flex-col justify-between rounded-lg border border-[#262B38] bg-[#0D1017] p-4 transition-colors hover:border-[#363D4E]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded border border-[#262B38] bg-[#181C26] px-2 py-0.5 font-mono text-xs font-medium text-[#A1A7B5]">
                        {project.key}
                      </span>
                      <Badge variant={PROJECT_STATUS_VARIANT[project.status]}>
                        {project.status}
                      </Badge>
                    </div>

                    <Link
                      to={`/projects/${project.id}/overview`}
                      className="mt-3 block truncate text-[15px] font-medium text-[#F4F5F7] hover:text-[#818CF8]"
                    >
                      {project.name}
                    </Link>

                    <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#8B92A5]">
                      <GitBranch className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">{project.repoName}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {project.techStack.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-[#181C26] px-2 py-0.5 text-[11px] font-medium text-[#A1A7B5]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-[#1B1F2B] pt-3">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-[#8B92A5]">Progress</span>
                        <span className="font-mono tabular-nums text-[#F4F5F7]">
                          {project.progressPercent}%
                        </span>
                      </div>
                      <div
                        className="h-1.5 w-full overflow-hidden rounded-full bg-[#1F2430]"
                        role="progressbar"
                        aria-valuenow={project.progressPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${project.name} completion`}
                      >
                        <div
                          className="h-full rounded-full bg-[#6366F1] transition-[width] duration-200"
                          style={{ width: `${project.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="text-[#A1A7B5]">
                        {project.completedTasks}/{project.totalTasks} tasks · {project.openBugs}{' '}
                        bugs
                      </span>
                      <Badge variant={ciMeta.variant}>
                        <CiIcon className="h-3 w-3" />
                        <span>CI {project.ciStatus}</span>
                      </Badge>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
