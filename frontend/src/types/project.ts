import type { KanbanStatus, ProjectStatus, TaskPriority } from '@/types/dashboard';

export type ProjectRole = 'Owner' | 'Admin' | 'Member' | 'Viewer';

export interface ProjectListItem {
  id: string;
  name: string;
  key: string;
  description: string;
  techStack: string[];
  status: ProjectStatus;
  githubRepo: string | null;
  userRole: ProjectRole;
  totalTasks: number;
  completedTasks: number;
  progressPercent: number;
  openBugs: number;
  memberCount: number;
  createdAt: string;
}

export interface ProjectMemberItem {
  id: string;
  name: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  role: ProjectRole;
  joinedAt: string;
}

export interface ProjectMilestoneItem {
  id: string;
  projectId: string;
  title: string;
  description: string;
  dueDate: string | null;
  status: 'Active' | 'Completed';
  totalItems: number;
  completedItems: number;
  progressPercent: number;
  createdAt: string;
}

export interface ProjectActivityItem {
  id: string;
  actionType: string;
  entityType: string;
  entityId: string;
  metadataJson: Record<string, unknown>;
  actorUsername: string;
  actorName: string;
  createdAt: string;
}

export interface ProjectOverviewResponse {
  project: {
    id: string;
    name: string;
    key: string;
    description: string;
    techStack: string[];
    status: ProjectStatus;
    githubRepo: string | null;
    userRole: ProjectRole;
    createdAt: string;
  };
  metrics: {
    completionPercent: number;
    totalTasks: number;
    openTasks: number;
    completedTasks: number;
    openBugs: number;
  };
  milestones: ProjectMilestoneItem[];
  members: ProjectMemberItem[];
  recentActivity: ProjectActivityItem[];
}

export interface TaskListItem {
  id: string;
  projectId: string;
  issueKey: string;
  title: string;
  description: string;
  status: KanbanStatus;
  priority: TaskPriority;
  labels: string[];
  assignee: {
    id: string;
    name: string;
    username: string;
    avatarUrl: string | null;
  } | null;
  milestone: {
    id: string;
    title: string;
  } | null;
  dueDate: string | null;
  position: number;
  createdBy: string;
  subtaskCount: number;
  completedSubtaskCount: number;
  linkedGithubCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSubtaskItem {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  position: number;
}

export interface TaskGithubLinkItem {
  id: string;
  linkType: 'commit' | 'pr';
  externalRef: string;
  title: string;
  url: string;
  author: string;
  createdAt: string;
}

export interface TaskCommentItem {
  id: string;
  body: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  createdAt: string;
}

export interface TaskDetailResponse {
  userRole: ProjectRole;
  task: {
    id: string;
    projectId: string;
    issueKey: string;
    title: string;
    description: string;
    status: KanbanStatus;
    priority: TaskPriority;
    labels: string[];
    assignee: { id: string; name: string; username: string } | null;
    milestone: { id: string; title: string } | null;
    dueDate: string | null;
    position: number;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
  };
  subtasks: TaskSubtaskItem[];
  githubLinks: TaskGithubLinkItem[];
  comments: TaskCommentItem[];
  activity: Array<{
    id: string;
    actionType: string;
    metadataJson: Record<string, unknown>;
    actorUsername: string;
    createdAt: string;
  }>;
}
