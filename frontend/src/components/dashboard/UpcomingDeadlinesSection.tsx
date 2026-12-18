import { CalendarClock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import type { UpcomingDeadlineItem } from '@/types/dashboard';

interface UpcomingDeadlinesSectionProps {
  deadlines?: UpcomingDeadlineItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

const URGENCY_VARIANT: Record<
  UpcomingDeadlineItem['urgency'],
  'danger' | 'warning' | 'default'
> = {
  Today: 'danger',
  Soon: 'warning',
  Scheduled: 'default',
};

export function UpcomingDeadlinesSection({
  deadlines,
  isLoading,
  isError,
  onRetry,
}: UpcomingDeadlinesSectionProps) {
  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-[#F59E0B]" strokeWidth={1.75} />
          <CardTitle>Upcoming Deadlines</CardTitle>
        </div>
        {!isLoading && !isError && deadlines ? (
          <span className="font-mono text-xs tabular-nums text-[#8B92A5]">
            {deadlines.length} upcoming
          </span>
        ) : null}
      </CardHeader>

      <CardContent>
        {isError ? (
          <ErrorState
            title="Deadlines unavailable"
            message="Failed to load upcoming milestones and due dates."
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3"
              >
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-5 w-16" />
              </div>
            ))}
          </div>
        ) : !deadlines || deadlines.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="No upcoming deadlines"
            description="Milestones and tasks with target due dates will appear here."
          />
        ) : (
          <div className="space-y-2.5">
            {deadlines.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3.5 transition-colors hover:border-[#363D4E]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                      {item.projectKey}
                    </Badge>
                    {item.issueKey ? (
                      <span className="font-mono text-[#A1A7B5]">{item.issueKey}</span>
                    ) : (
                      <span className="text-[#8B92A5]">{item.kind}</span>
                    )}
                  </div>
                  <p className="truncate text-sm font-medium text-[#F4F5F7]">{item.title}</p>
                  <p className="font-mono text-xs tabular-nums text-[#8B92A5]">
                    {item.dueLabel} · {item.progressOrStatus}
                  </p>
                </div>

                <Badge variant={URGENCY_VARIANT[item.urgency]} className="shrink-0">
                  {item.urgency}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
