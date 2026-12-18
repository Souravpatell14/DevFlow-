import { Bug, CheckCircle2, FolderKanban, ListTodo } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/state-panels';
import type { DashboardSummaryMetrics } from '@/types/dashboard';

interface SummaryCardsProps {
  summary?: DashboardSummaryMetrics;
  isLoading: boolean;
  isError: boolean;
  onRetry?: () => void;
}

export function SummaryCards({ summary, isLoading, isError, onRetry }: SummaryCardsProps) {
  if (isError) {
    return (
      <ErrorState
        title="Summary metrics unavailable"
        message="Failed to load workspace summary counts."
        onRetry={onRetry}
      />
    );
  }

  if (isLoading || !summary) {
    return (
      <section aria-label="Workspace summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="p-4 md:p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-7 rounded-md" />
            </div>
            <Skeleton className="mt-3 h-8 w-16" />
            <Skeleton className="mt-2 h-3 w-32" />
          </Card>
        ))}
      </section>
    );
  }

  const completionPct =
    summary.totalTasks > 0 ? Math.round((summary.completedTasks / summary.totalTasks) * 100) : 0;

  const cards = [
    {
      label: 'Total Projects',
      value: summary.totalProjects,
      sublabel: `${summary.activeProjects} active repositories`,
      icon: FolderKanban,
      iconBg: 'bg-[#6366F1]/14 text-[#818CF8] border-[#6366F1]/25',
    },
    {
      label: 'Total Tasks',
      value: summary.totalTasks,
      sublabel: `${summary.inProgressTasks} active in progress`,
      icon: ListTodo,
      iconBg: 'bg-[#38BDF8]/12 text-[#38BDF8] border-[#38BDF8]/25',
    },
    {
      label: 'Open Bugs',
      value: summary.openBugs,
      sublabel: `${summary.criticalHighBugs} critical or high severity`,
      icon: Bug,
      iconBg: 'bg-[#EF4444]/12 text-[#EF4444] border-[#EF4444]/25',
    },
    {
      label: 'Completed Tasks',
      value: summary.completedTasks,
      sublabel: `${completionPct}% overall completion`,
      icon: CheckCircle2,
      iconBg: 'bg-[#10B981]/12 text-[#10B981] border-[#10B981]/25',
    },
  ];

  return (
    <section
      aria-label="Workspace summary"
      className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((item) => {
        const Icon = item.icon;
        return (
          <Card
            key={item.label}
            className="p-4 transition-colors hover:border-[#363D4E] md:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#A1A7B5]">{item.label}</p>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-md border ${item.iconBg}`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-[#F4F5F7]">
              {item.value}
            </p>
            <p className="mt-1 text-xs tabular-nums text-[#8B92A5]">{item.sublabel}</p>
          </Card>
        );
      })}
    </section>
  );
}
