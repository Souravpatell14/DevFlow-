import { desc, eq, inArray } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { getDatabase } from '../../database/index.js';
import {
  activityLogs,
  bugs,
  milestones,
  projectMembers,
  projects,
  tasks,
  users,
  workflowRuns,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';

const KANBAN_STATUSES = ['Backlog', 'To Do', 'In Progress', 'In Review', 'Done'] as const;

export async function getDashboardSummary(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const db = getDatabase();
  const userId = req.user.id;

  const memberships = await db
    .select({
      projectId: projectMembers.projectId,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .where(eq(projectMembers.userId, userId));

  const projectIds = memberships.map((m) => m.projectId);

  if (projectIds.length === 0) {
    res.status(200).json({
      dataSource: 'database',
      modulesReady: true,
      user: {
        id: req.user.id,
        name: req.user.name,
        username: req.user.username,
      },
      summary: {
        totalProjects: 0,
        activeProjects: 0,
        totalTasks: 0,
        inProgressTasks: 0,
        openBugs: 0,
        criticalHighBugs: 0,
        completedTasks: 0,
      },
      projects: [],
      taskDistribution: KANBAN_STATUSES.map((status) => ({ status, count: 0 })),
      myTasks: [],
      recentActivity: [],
      upcomingDeadlines: [],
    });
    return;
  }

  const [userProjects, projectTasks, projectBugs, projectMilestones, recentActs, latestRuns] =
    await Promise.all([
      db.select().from(projects).where(inArray(projects.id, projectIds)),
      db.select().from(tasks).where(inArray(tasks.projectId, projectIds)),
      db.select().from(bugs).where(inArray(bugs.projectId, projectIds)),
      db.select().from(milestones).where(inArray(milestones.projectId, projectIds)),
      db
        .select({
          id: activityLogs.id,
          projectId: activityLogs.projectId,
          actionType: activityLogs.actionType,
          entityType: activityLogs.entityType,
          entityId: activityLogs.entityId,
          metadataJson: activityLogs.metadataJson,
          createdAt: activityLogs.createdAt,
          actorUsername: users.username,
        })
        .from(activityLogs)
        .innerJoin(users, eq(activityLogs.actorId, users.id))
        .where(inArray(activityLogs.projectId, projectIds))
        .orderBy(desc(activityLogs.createdAt))
        .limit(12),
      db
        .select()
        .from(workflowRuns)
        .where(inArray(workflowRuns.projectId, projectIds))
        .orderBy(desc(workflowRuns.startedAt))
        .limit(20),
    ]);

  const projectMap = new Map(userProjects.map((p) => [p.id, p]));

  const statusCounts = new Map<string, number>();
  for (const status of KANBAN_STATUSES) {
    statusCounts.set(status, 0);
  }
  for (const t of projectTasks) {
    statusCounts.set(t.status, (statusCounts.get(t.status) ?? 0) + 1);
  }

  const activeProjects = userProjects.filter((p) => p.status === 'Active').length;
  const completedTasks = statusCounts.get('Done') ?? 0;
  const inProgressTasks = statusCounts.get('In Progress') ?? 0;

  const openBugRecords = projectBugs.filter(
    (b) => b.status !== 'Resolved' && b.status !== 'Closed'
  );
  const criticalHighBugs = openBugRecords.filter(
    (b) => b.severity === 'Critical' || b.severity === 'High'
  ).length;

  const projectCards = userProjects.map((project) => {
    const pTasks = projectTasks.filter((t) => t.projectId === project.id);
    const pDone = pTasks.filter((t) => t.status === 'Done').length;
    const pOpenBugs = openBugRecords.filter((b) => b.projectId === project.id).length;
    const latestRun = latestRuns.find((r) => r.projectId === project.id);
    const ciStatus =
      latestRun?.conclusion === 'failure'
        ? 'Failed'
        : latestRun?.status === 'in_progress'
          ? 'Running'
          : 'Passed';

    return {
      id: project.id,
      key: project.key,
      name: project.name,
      status: project.status,
      progressPercent: pTasks.length > 0 ? Math.round((pDone / pTasks.length) * 100) : 0,
      completedTasks: pDone,
      totalTasks: pTasks.length,
      openBugs: pOpenBugs,
      techStack: project.techStack,
      ciStatus,
      repoName: project.githubRepo ?? 'Not linked',
    };
  });

  const myTasks = projectTasks
    .filter((t) => t.assigneeId === userId)
    .slice(0, 15)
    .map((t) => ({
      id: t.id,
      issueKey: t.issueKey,
      projectKey: projectMap.get(t.projectId)?.key ?? 'PRJ',
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDateLabel: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : 'No due date',
      dueDateIso: t.dueDate ? t.dueDate.toISOString().slice(0, 10) : '9999-12-31',
    }));

  const recentActivity = recentActs.map((act) => ({
    id: act.id,
    category:
      act.entityType === 'bug'
        ? 'bug'
        : act.entityType === 'devops'
          ? 'devops'
          : act.entityType === 'ai'
            ? 'ai'
            : 'task',
    actorHandle: `@${act.actorUsername}`,
    summary:
      typeof act.metadataJson.summary === 'string'
        ? act.metadataJson.summary
        : `${act.actionType} ${act.entityType}`,
    issueKey:
      typeof act.metadataJson.issueKey === 'string' ? act.metadataJson.issueKey : undefined,
    projectKey: projectMap.get(act.projectId)?.key ?? 'PRJ',
    timestampLabel: act.createdAt.toISOString().slice(0, 16).replace('T', ' '),
  }));

  const todayIso = new Date().toISOString().slice(0, 10);
  const deadlines: Array<{
    id: string;
    title: string;
    issueKey?: string;
    projectKey: string;
    kind: 'Milestone' | 'Task' | 'Bug';
    dueLabel: string;
    urgency: 'Today' | 'Soon' | 'Scheduled';
    progressOrStatus: string;
    sortKey: string;
  }> = [];

  for (const m of projectMilestones) {
    if (!m.dueDate || m.status === 'Completed') continue;
    const iso = m.dueDate.toISOString().slice(0, 10);
    deadlines.push({
      id: m.id,
      title: m.title,
      projectKey: projectMap.get(m.projectId)?.key ?? 'PRJ',
      kind: 'Milestone',
      dueLabel: iso,
      urgency: iso <= todayIso ? 'Today' : 'Scheduled',
      progressOrStatus: m.status,
      sortKey: iso,
    });
  }

  for (const t of projectTasks) {
    if (!t.dueDate || t.status === 'Done') continue;
    const iso = t.dueDate.toISOString().slice(0, 10);
    deadlines.push({
      id: t.id,
      title: t.title,
      issueKey: t.issueKey,
      projectKey: projectMap.get(t.projectId)?.key ?? 'PRJ',
      kind: 'Task',
      dueLabel: iso,
      urgency: iso <= todayIso ? 'Today' : 'Soon',
      progressOrStatus: t.status,
      sortKey: iso,
    });
  }

  deadlines.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

  res.status(200).json({
    dataSource: 'database',
    modulesReady: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      username: req.user.username,
    },
    summary: {
      totalProjects: userProjects.length,
      activeProjects,
      totalTasks: projectTasks.length,
      inProgressTasks,
      openBugs: openBugRecords.length,
      criticalHighBugs,
      completedTasks,
    },
    projects: projectCards,
    taskDistribution: KANBAN_STATUSES.map((status) => ({
      status,
      count: statusCounts.get(status) ?? 0,
    })),
    myTasks,
    recentActivity,
    upcomingDeadlines: deadlines.slice(0, 8).map(({ sortKey: _s, ...rest }) => rest),
  });
}
