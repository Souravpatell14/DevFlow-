import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import { KANBAN_STATUS_META, KANBAN_STATUS_ORDER } from '@/lib/statusTokens';
import type { TaskStatusDistribution } from '@/types/dashboard';

interface TaskProgressCardProps {
  distribution?: TaskStatusDistribution[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export function TaskProgressCard({
  distribution,
  isLoading,
  isError,
  onRetry,
}: TaskProgressCardProps) {
  const totalCount =
    distribution?.reduce((acc, item) => acc + item.count, 0) ?? 0;

  const doneCount =
    distribution?.find((item) => item.status === 'Done')?.count ?? 0;
  const donePercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#8B5CF6]" strokeWidth={1.75} />
          <CardTitle>Task Progress</CardTitle>
        </div>
        {!isLoading && !isError && totalCount > 0 ? (
          <span className="font-mono text-xs tabular-nums text-[#10B981]">
            {donePercent}% done
          </span>
        ) : null}
      </CardHeader>

      <CardContent>
        {isError ? (
          <ErrorState
            title="Progress unavailable"
            message="Could not render task status breakdown."
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-3 w-full rounded-full" />
            <div className="space-y-2.5 pt-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-4 w-14" />
                </div>
              ))}
            </div>
          </div>
        ) : !distribution || totalCount === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="No task data yet"
            description="Task status distribution across Backlog, To Do, In Progress, In Review, and Done will appear here."
          />
        ) : (
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-xs text-[#8B92A5]">Workflow distribution</p>
                <p className="font-mono text-xs tabular-nums text-[#A1A7B5]">
                  {totalCount} total tasks
                </p>
              </div>
              {/* Stacked 5-status progress bar */}
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#1F2430]"
                role="img"
                aria-label={`Task progress: ${donePercent}% done across ${totalCount} tasks`}
              >
                {KANBAN_STATUS_ORDER.map((status) => {
                  const count =
                    distribution.find((d) => d.status === status)?.count ?? 0;
                  if (count === 0) return null;
                  const widthPct = (count / totalCount) * 100;
                  const meta = KANBAN_STATUS_META[status];
                  return (
                    <div
                      key={status}
                      title={`${status}: ${count}`}
                      className={`${meta.barClass} h-full border-r border-[#090B10]/40 last:border-r-0`}
                      style={{ width: `${widthPct}%` }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              {KANBAN_STATUS_ORDER.map((status) => {
                const count =
                  distribution.find((d) => d.status === status)?.count ?? 0;
                const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                const meta = KANBAN_STATUS_META[status];
                const Icon = meta.icon;

                return (
                  <div
                    key={status}
                    className="flex items-center justify-between gap-2 rounded-md border border-[#1B1F2B] bg-[#0D1017] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: meta.color }}
                        strokeWidth={1.75}
                      />
                      <span className="font-medium text-[#F4F5F7]">{status}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-[#8B92A5]">{pct}%</span>
                      <span className="min-w-[2ch] text-right font-medium text-[#F4F5F7]">
                        {count}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
