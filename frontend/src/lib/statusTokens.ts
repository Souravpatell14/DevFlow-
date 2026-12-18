import {
  AlertOctagon,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Circle,
  CircleDashed,
  Clock,
  Eye,
  Minus,
  XCircle,
} from 'lucide-react';
import type { CiHealthStatus, KanbanStatus, ProjectStatus, TaskPriority } from '@/types/dashboard';

export const KANBAN_STATUS_ORDER: KanbanStatus[] = [
  'Backlog',
  'To Do',
  'In Progress',
  'In Review',
  'Done',
];

export const KANBAN_STATUS_META: Record<
  KanbanStatus,
  {
    color: string;
    barClass: string;
    badgeVariant: 'default' | 'warning' | 'info' | 'success';
    icon: typeof Circle;
  }
> = {
  Backlog: {
    color: '#94A3B8',
    barClass: 'bg-[#94A3B8]',
    badgeVariant: 'default',
    icon: CircleDashed,
  },
  'To Do': {
    color: '#CBD5E1',
    barClass: 'bg-[#CBD5E1]',
    badgeVariant: 'default',
    icon: Circle,
  },
  'In Progress': {
    color: '#F59E0B',
    barClass: 'bg-[#F59E0B]',
    badgeVariant: 'warning',
    icon: Clock,
  },
  'In Review': {
    color: '#38BDF8',
    barClass: 'bg-[#38BDF8]',
    badgeVariant: 'info',
    icon: Eye,
  },
  Done: {
    color: '#10B981',
    barClass: 'bg-[#10B981]',
    badgeVariant: 'success',
    icon: CheckCircle2,
  },
};

export const PRIORITY_META: Record<
  TaskPriority,
  {
    rank: number;
    textClass: string;
    icon: typeof AlertOctagon;
  }
> = {
  Urgent: { rank: 0, textClass: 'text-[#EF4444]', icon: AlertOctagon },
  High: { rank: 1, textClass: 'text-[#F97316]', icon: ArrowUp },
  Medium: { rank: 2, textClass: 'text-[#F59E0B]', icon: Minus },
  Low: { rank: 3, textClass: 'text-[#8B92A5]', icon: ArrowDown },
};

export const PROJECT_STATUS_VARIANT: Record<
  ProjectStatus,
  'success' | 'warning' | 'default'
> = {
  Active: 'success',
  'On Hold': 'warning',
  Archived: 'default',
};

export const CI_STATUS_META: Record<
  CiHealthStatus,
  {
    variant: 'success' | 'danger' | 'warning';
    icon: typeof CheckCircle2;
  }
> = {
  Passed: { variant: 'success', icon: CheckCircle2 },
  Failed: { variant: 'danger', icon: XCircle },
  Running: { variant: 'warning', icon: Clock },
};

export type BugSeverityToken = 'Critical' | 'High' | 'Medium' | 'Low';
export type BugStatusToken = 'Open' | 'Triaged' | 'In Progress' | 'Resolved' | 'Closed';

export const BUG_SEVERITY_ORDER: BugSeverityToken[] = ['Critical', 'High', 'Medium', 'Low'];

export const BUG_SEVERITY_META: Record<
  BugSeverityToken,
  {
    badgeVariant: 'danger' | 'warning' | 'info' | 'default';
    textClass: string;
  }
> = {
  Critical: { badgeVariant: 'danger', textClass: 'text-[#EF4444]' },
  High: { badgeVariant: 'warning', textClass: 'text-[#F97316]' },
  Medium: { badgeVariant: 'info', textClass: 'text-[#F59E0B]' },
  Low: { badgeVariant: 'default', textClass: 'text-[#8B92A5]' },
};

export const BUG_STATUS_ORDER: BugStatusToken[] = [
  'Open',
  'Triaged',
  'In Progress',
  'Resolved',
  'Closed',
];

export const BUG_STATUS_META: Record<
  BugStatusToken,
  {
    badgeVariant: 'danger' | 'info' | 'warning' | 'success' | 'default';
  }
> = {
  Open: { badgeVariant: 'danger' },
  Triaged: { badgeVariant: 'info' },
  'In Progress': { badgeVariant: 'warning' },
  Resolved: { badgeVariant: 'success' },
  Closed: { badgeVariant: 'default' },
};
