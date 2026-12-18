import { useState } from 'react';
import {
  Bug,
  CheckCircle2,
  Database,
  FolderPlus,
  Info,
  Loader2,
  Plus,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ReportBugModal } from '@/components/bugs/ReportBugModal';
import { MyTasksSection } from '@/components/dashboard/MyTasksSection';
import { ProjectOverviewSection } from '@/components/dashboard/ProjectOverviewSection';
import { RecentActivitySection } from '@/components/dashboard/RecentActivitySection';
import { SummaryCards } from '@/components/dashboard/SummaryCards';
import { TaskProgressCard } from '@/components/dashboard/TaskProgressCard';
import { UpcomingDeadlinesSection } from '@/components/dashboard/UpcomingDeadlinesSection';
import { CreateProjectModal } from '@/components/projects/CreateProjectModal';
import { CreateTaskModal } from '@/components/tasks/CreateTaskModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useHealthCheck } from '@/hooks/useHealthCheck';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    data: dashboardResult,
    isLoading: isDashboardLoading,
    isError: isDashboardError,
    refetch: refetchDashboard,
  } = useDashboardData();

  const {
    data: healthData,
    isLoading: isHealthLoading,
    isError: isHealthError,
    refetch: refetchHealth,
    isFetching: isHealthFetching,
  } = useHealthCheck();

  const [quickActionNotice, setQuickActionNotice] = useState<string | null>(null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [reportBugOpen, setReportBugOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);

  const dashboard = dashboardResult?.data;

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 p-4 md:p-6">
      {/* 1. Welcome Header & Quick Actions */}
      <section
        aria-label="Welcome and quick actions"
        className="flex flex-col gap-4 rounded-lg border border-[#262B38] bg-[#11141C] p-5 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] text-[#F4F5F7]">
              {getGreeting()}, {dashboard?.userName ?? user?.name ?? 'Developer'}
            </h2>
            {dashboardResult && dashboardResult.dataSource !== 'database' ? (
              <Badge variant="primary">Preview Data (Mock)</Badge>
            ) : null}
            <button
              type="button"
              onClick={() => void refetchHealth()}
              disabled={isHealthFetching}
              title="Real API & PGlite status (/api/v1/health) — click to refresh"
              className="cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            >
              {isHealthLoading ? (
                <Badge variant="warning">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>API Checking</span>
                </Badge>
              ) : isHealthError ? (
                <Badge variant="danger">
                  <XCircle className="h-3 w-3" />
                  <span>API Offline</span>
                </Badge>
              ) : (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" />
                  <Database className="h-3 w-3" />
                  <span>PGlite {healthData?.database ?? 'connected'}</span>
                </Badge>
              )}
            </button>
          </div>

          <p className="text-sm text-[#A1A7B5]">
            Monitor active repositories, track sprint execution, and stay ahead of critical bugs
            and deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="default"
            size="sm"
            onClick={() => setCreateTaskOpen(true)}
          >
            <Plus />
            <span>New Task</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setReportBugOpen(true)}
          >
            <Bug />
            <span>Report Bug</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setCreateProjectOpen(true)}
          >
            <FolderPlus />
            <span>New Project</span>
          </Button>

          <Button variant="ai" size="sm" asChild>
            <Link to="/ai">
              <Sparkles />
              <span>Ask AI</span>
            </Link>
          </Button>
        </div>
      </section>

      {quickActionNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#6366F1]/30 bg-[#6366F1]/12 px-4 py-2.5 text-xs text-[#F4F5F7]"
        >
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 shrink-0 text-[#818CF8]" />
            <span>{quickActionNotice}</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 min-h-0 min-w-0"
            aria-label="Dismiss notice"
            onClick={() => setQuickActionNotice(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : null}

      {/* 2. Four Summary Cards */}
      <SummaryCards
        summary={dashboard?.summary}
        isLoading={isDashboardLoading}
        isError={isDashboardError}
        onRetry={() => void refetchDashboard()}
      />

      {/* 3. Project Overview Cards */}
      <ProjectOverviewSection
        projects={dashboard?.projects}
        isLoading={isDashboardLoading}
        isError={isDashboardError}
        onRetry={() => void refetchDashboard()}
      />

      {/* 4 & 5. My Tasks + Task Progress Visualization */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MyTasksSection
            tasks={dashboard?.myTasks}
            isLoading={isDashboardLoading}
            isError={isDashboardError}
            onRetry={() => void refetchDashboard()}
          />
        </div>
        <div className="lg:col-span-5">
          <TaskProgressCard
            distribution={dashboard?.taskDistribution}
            isLoading={isDashboardLoading}
            isError={isDashboardError}
            onRetry={() => void refetchDashboard()}
          />
        </div>
      </div>

      {/* 6 & 7. Recent Activity + Upcoming Deadlines */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <RecentActivitySection
            items={dashboard?.recentActivity}
            isLoading={isDashboardLoading}
            isError={isDashboardError}
            onRetry={() => void refetchDashboard()}
          />
        </div>
        <div className="lg:col-span-5">
          <UpcomingDeadlinesSection
            deadlines={dashboard?.upcomingDeadlines}
            isLoading={isDashboardLoading}
            isError={isDashboardError}
            onRetry={() => void refetchDashboard()}
          />
        </div>
      </div>
      <CreateTaskModal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
      />

      <ReportBugModal
        open={reportBugOpen}
        onClose={() => setReportBugOpen(false)}
      />

      <CreateProjectModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        onCreated={(project) => navigate(`/projects/${project.id}/overview`)}
      />
    </div>
  );
}
