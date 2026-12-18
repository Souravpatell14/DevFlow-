import type { BugSeverityToken, BugStatusToken } from '@/lib/statusTokens';
import type { ProjectRole, TaskGithubLinkItem } from '@/types/project';

export type BugSeverity = BugSeverityToken;
export type BugStatus = BugStatusToken;

export interface BugListItem {
  id: string;
  projectId: string;
  issueKey: string;
  title: string;
  severity: BugSeverity;
  status: BugStatus;
  environment: string;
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
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectBugsResponse {
  userRole: ProjectRole;
  summary: {
    total: number;
    open: number;
    critical: number;
    high: number;
    resolvedOrClosed: number;
  };
  bugs: BugListItem[];
}

export interface BugDetailResponse {
  userRole: ProjectRole;
  bug: {
    id: string;
    projectId: string;
    issueKey: string;
    title: string;
    severity: BugSeverity;
    status: BugStatus;
    stepsToReproduce: string;
    expectedBehavior: string;
    actualBehavior: string;
    environment: string;
    stackTrace: string;
    resolutionNotes: string;
    assignee: { id: string; name: string; username: string } | null;
    milestone: { id: string; title: string } | null;
    reporter: { id: string; name: string; username: string } | null;
    dueDate: string | null;
    createdBy: string;
    createdAt: string;
    updatedAt: string;
  };
  githubLinks: TaskGithubLinkItem[];
  comments: Array<{
    id: string;
    body: string;
    authorId: string;
    authorName: string;
    authorUsername: string;
    createdAt: string;
  }>;
  activity: Array<{
    id: string;
    actionType: string;
    metadataJson: Record<string, unknown>;
    actorUsername: string;
    createdAt: string;
  }>;
}
