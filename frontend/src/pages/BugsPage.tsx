import { useEffect, useState } from 'react';
import { Bug, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { BugDetailDrawer } from '@/components/bugs/BugDetailDrawer';
import { ReportBugModal } from '@/components/bugs/ReportBugModal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { useProjectBugs } from '@/hooks/useBugs';
import { useProjectMembers, useProjectMilestones } from '@/hooks/useProjects';
import { setLastActiveProjectId } from '@/lib/projectSession';
import {
  BUG_SEVERITY_META,
  BUG_SEVERITY_ORDER,
  BUG_STATUS_META,
  BUG_STATUS_ORDER,
} from '@/lib/statusTokens';

export function BugsPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [milestoneFilter, setMilestoneFilter] = useState('');
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (projectId) setLastActiveProjectId(projectId);
  }, [projectId]);

  const { data, isLoading, isError, refetch } = useProjectBugs(projectId, {
    q: search || undefined,
    severity: severityFilter || undefined,
    status: statusFilter || undefined,
    assigneeId: assigneeFilter || undefined,
    milestoneId: milestoneFilter || undefined,
  });

  const { data: membersData } = useProjectMembers(projectId);
  const { data: milestones = [] } = useProjectMilestones(projectId);

  const selectedBugId = searchParams.get('bugId');
  const canWrite = data ? data.userRole !== 'Viewer' : false;
  const hasFilters = Boolean(
    search || severityFilter || statusFilter || assigneeFilter || milestoneFilter
  );

  function openBugDrawer(id: string) {
    const next = new URLSearchParams(searchParams);
    next.set('bugId', id);
    setSearchParams(next);
  }

  function closeBugDrawer() {
    const next = new URLSearchParams(searchParams);
    next.delete('bugId');
    setSearchParams(next);
  }

  function clearFilters() {
    setSearch('');
    setSeverityFilter('');
    setStatusFilter('');
    setAssigneeFilter('');
    setMilestoneFilter('');
  }

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-[#F4F5F7]">Bug Tracker</h2>
          <p className="text-xs text-[#A1A7B5]">
            Track reproduction steps, severity triage, stack traces, and verified fixes.
          </p>
        </div>

        {canWrite ? (
          <Button
            onClick={() => setReportOpen(true)}
            className="min-h-[44px] sm:min-h-[36px]"
          >
            <Plus className="h-4 w-4" />
            <span>Report Bug</span>
          </Button>
        ) : null}
      </div>

      {/* Summary Strip */}
      {data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#8B92A5]">Open / Active</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F4F5F7]">
                {data.summary.open}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#8B92A5]">Critical Unresolved</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#EF4444]">
                {data.summary.critical}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#8B92A5]">High Unresolved</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#F97316]">
                {data.summary.high}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <p className="text-[11px] font-medium text-[#8B92A5]">Resolved / Closed</p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#10B981]">
                {data.summary.resolvedOrClosed}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Filter Bar */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-[#262B38] bg-[#11141C] p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B92A5]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search key, title, environment..."
            className="h-9 w-full rounded-[6px] border border-[#262B38] bg-[#0D1017] pl-9 pr-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7585] focus:border-[#6366F1] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="hidden h-4 w-4 text-[#8B92A5] sm:block" />
          <select
            aria-label="Filter by severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">All Severities</option>
            {BUG_SEVERITY_ORDER.map((sev) => (
              <option key={sev} value={sev}>
                {sev}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-[6px] border border-[#262B38] bg-[#0D1017] px-2.5 text-xs text-[#F4F5F7]"
          >
            <option value="">All Statuses</option>
            {BUG_STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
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
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear All
            </Button>
          ) : null}
        </div>
      </div>

      {isError ? (
        <ErrorState
          title="Unable to load bug reports"
          message="There was a problem loading bugs for this project."
          onRetry={() => void refetch()}
        />
      ) : isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      ) : !data || data.bugs.length === 0 ? (
        <EmptyState
          icon={<Bug className="h-5 w-5" />}
          title={hasFilters ? 'No matching bugs' : 'No bugs reported yet'}
          description={
            hasFilters
              ? 'No bug reports match your active filters.'
              : 'Zero known defects tracked here. Report a bug if an issue is reproduced.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Clear All Filters
              </Button>
            ) : canWrite ? (
              <Button size="sm" onClick={() => setReportOpen(true)}>
                <Plus className="h-4 w-4" />
                <span>Report First Bug</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-2.5 md:hidden">
            {data.bugs.map((bug) => (
              <button
                key={bug.id}
                type="button"
                onClick={() => openBugDrawer(bug.id)}
                className="block w-full cursor-pointer space-y-2 rounded-lg border border-[#262B38] bg-[#11141C] p-4 text-left hover:border-[#363D4E]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#A1A7B5]">{bug.issueKey}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={BUG_SEVERITY_META[bug.severity].badgeVariant}>
                      {bug.severity}
                    </Badge>
                    <Badge variant={BUG_STATUS_META[bug.status].badgeVariant}>{bug.status}</Badge>
                  </div>
                </div>
                <p className="text-sm font-medium text-[#F4F5F7]">{bug.title}</p>
                <div className="flex items-center justify-between text-xs text-[#8B92A5]">
                  <span>{bug.assignee ? `@${bug.assignee.username}` : 'Unassigned'}</span>
                  <span className="font-mono">{new Date(bug.updatedAt).toLocaleDateString()}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Desktop / Tablet Table */}
          <div className="hidden overflow-x-auto rounded-lg border border-[#262B38] bg-[#11141C] md:block">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-[#262B38] bg-[#181C26] text-[11px] font-semibold uppercase tracking-wider text-[#8B92A5]">
                <tr>
                  <th className="px-4 py-3">Key</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Environment</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B1F2B]">
                {data.bugs.map((bug) => (
                  <tr
                    key={bug.id}
                    onClick={() => openBugDrawer(bug.id)}
                    className="cursor-pointer transition-colors hover:bg-[#181C26]/70"
                  >
                    <td className="px-4 py-3 font-mono text-[#A1A7B5]">{bug.issueKey}</td>
                    <td className="px-4 py-3 font-medium text-[#F4F5F7]">{bug.title}</td>
                    <td className="px-4 py-3">
                      <Badge variant={BUG_SEVERITY_META[bug.severity].badgeVariant}>
                        {bug.severity}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={BUG_STATUS_META[bug.status].badgeVariant}>{bug.status}</Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#8B92A5]">
                      {bug.environment || '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#CBD5E1]">
                      {bug.assignee ? `@${bug.assignee.username}` : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#8B92A5]">
                      {new Date(bug.updatedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {projectId ? (
        <ReportBugModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          defaultProjectId={projectId}
          onCreated={(id) => openBugDrawer(id)}
        />
      ) : null}

      <BugDetailDrawer bugId={selectedBugId} onClose={closeBugDrawer} />
    </div>
  );
}
