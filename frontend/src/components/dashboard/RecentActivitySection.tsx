import { useMemo, useState } from 'react';
import { Activity, Bug, CheckSquare, GitCommit, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, ErrorState } from '@/components/ui/state-panels';
import type { ActivityCategory, RecentActivityItem } from '@/types/dashboard';

interface RecentActivitySectionProps {
  items?: RecentActivityItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

const CATEGORY_ICON: Record<
  ActivityCategory,
  { icon: typeof Activity; colorClass: string }
> = {
  task: { icon: CheckSquare, colorClass: 'text-[#6366F1] bg-[#6366F1]/14' },
  bug: { icon: Bug, colorClass: 'text-[#EF4444] bg-[#EF4444]/12' },
  devops: { icon: GitCommit, colorClass: 'text-[#38BDF8] bg-[#38BDF8]/12' },
  ai: { icon: Sparkles, colorClass: 'text-[#8B5CF6] bg-[#8B5CF6]/14' },
};

export function RecentActivitySection({
  items,
  isLoading,
  isError,
  onRetry,
}: RecentActivitySectionProps) {
  const [filter, setFilter] = useState<'all' | ActivityCategory>('all');

  const filtered = useMemo(() => {
    if (!items) return [];
    if (filter === 'all') return items;
    return items.filter((item) => item.category === filter);
  }, [items, filter]);

  return (
    <Card className="h-full">
      <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#6366F1]" strokeWidth={1.75} />
          <CardTitle>Recent Activity</CardTitle>
        </div>

        <div className="flex flex-wrap gap-1">
          {(['all', 'task', 'bug', 'devops', 'ai'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[36px] sm:min-h-[28px] cursor-pointer rounded-md border px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                filter === tab
                  ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#F4F5F7]'
                  : 'border-[#262B38] bg-[#181C26] text-[#A1A7B5] hover:text-[#F4F5F7]'
              }`}
            >
              {tab === 'devops' ? 'DevOps' : tab === 'ai' ? 'AI' : tab}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {isError ? (
          <ErrorState
            title="Activity stream unavailable"
            message="Failed to load recent workspace events."
            onRetry={onRetry}
          />
        ) : isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3">
                <Skeleton className="h-7 w-7 shrink-0 rounded-md" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-4/5" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No matching activity"
            description="Events from tasks, bugs, AI sessions, and GitHub webhooks will stream here."
            action={
              filter !== 'all' ? (
                <Button variant="secondary" size="sm" onClick={() => setFilter('all')}>
                  Show All Events
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ol className="space-y-3">
            {filtered.map((item) => {
              const meta = CATEGORY_ICON[item.category];
              const Icon = meta.icon;

              return (
                <li
                  key={item.id}
                  className="flex items-start gap-3 rounded-lg border border-[#1B1F2B] bg-[#0D1017] p-3"
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${meta.colorClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-5 text-[#F4F5F7]">
                      <span className="font-mono font-medium text-[#A1A7B5]">
                        {item.actorHandle}
                      </span>{' '}
                      {item.summary}{' '}
                      {item.issueKey ? (
                        <span className="font-mono font-medium text-[#818CF8]">
                          {item.issueKey}
                        </span>
                      ) : null}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#8B92A5]">
                      <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                        {item.projectKey}
                      </Badge>
                      <span className="tabular-nums">{item.timestampLabel}</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
