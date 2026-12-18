export type KanbanStatus = 'Backlog' | 'To Do' | 'In Progress' | 'In Review' | 'Done';

export type TaskPriority = 'Urgent' | 'High' | 'Medium' | 'Low';

export type ProjectStatus = 'Active' | 'On Hold' | 'Archived';

export type CiHealthStatus = 'Passed' | 'Failed' | 'Running';

export type ActivityCategory = 'task' | 'bug' | 'devops' | 'ai';

export interface DashboardSummaryMetrics {
  totalProjects: number;
  activeProjects: number;
  totalTasks: number;
  inProgressTasks: number;
  openBugs: number;
  criticalHighBugs: number;
  completedTasks: number;
}

export interface ProjectOverviewItem {
  id: string;
  key: string;
  name: string;
  status: ProjectStatus;
  progressPercent: number;
  completedTasks: number;
  totalTasks: number;
  openBugs: number;
  techStack: string[];
  ciStatus: CiHealthStatus;
  repoName: string;
}

export interface TaskStatusDistribution {
  status: KanbanStatus;
  count: number;
}

export interface MyTaskItem {
  id: string;
  issueKey: string;
  projectKey: string;
  title: string;
  status: KanbanStatus;
  priority: TaskPriority;
  dueDateLabel: string;
  dueDateIso: string;
}

export interface RecentActivityItem {
  id: string;
  category: ActivityCategory;
  actorHandle: string;
  summary: string;
  issueKey?: string;
  projectKey: string;
  timestampLabel: string;
}

export interface UpcomingDeadlineItem {
  id: string;
  title: string;
  issueKey?: string;
  projectKey: string;
  kind: 'Milestone' | 'Task' | 'Bug';
  dueLabel: string;
  urgency: 'Today' | 'Soon' | 'Scheduled';
  progressOrStatus: string;
}

export interface DashboardMockData {
  userName: string;
  summary: DashboardSummaryMetrics;
  projects: ProjectOverviewItem[];
  taskDistribution: TaskStatusDistribution[];
  myTasks: MyTaskItem[];
  recentActivity: RecentActivityItem[];
  upcomingDeadlines: UpcomingDeadlineItem[];
}
