import { and, desc, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  activityLogs,
  bugs,
  comments,
  issueGithubLinks,
  milestones,
  notifications,
  projectMembers,
  users,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { sseHub } from '../events/sseHub.js';
import {
  allocateNextIssueKey,
  assertProjectRole,
  recordActivity,
} from '../projects/projectAccess.js';

const uuidSchema = z.string().uuid('Invalid identifier format');
const bugSeveritySchema = z.enum(['Critical', 'High', 'Medium', 'Low']);
const bugStatusSchema = z.enum(['Open', 'Triaged', 'In Progress', 'Resolved', 'Closed']);

const createBugSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  severity: bugSeveritySchema.optional().default('Medium'),
  status: bugStatusSchema.optional().default('Open'),
  stepsToReproduce: z.string().trim().max(10000).optional().default(''),
  expectedBehavior: z.string().trim().max(5000).optional().default(''),
  actualBehavior: z.string().trim().max(5000).optional().default(''),
  environment: z.string().trim().max(300).optional().default(''),
  stackTrace: z.string().trim().max(25000).optional().default(''),
  resolutionNotes: z.string().trim().max(5000).optional().default(''),
  assigneeId: z.string().uuid().nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

const updateBugSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  severity: bugSeveritySchema.optional(),
  status: bugStatusSchema.optional(),
  stepsToReproduce: z.string().trim().max(10000).optional(),
  expectedBehavior: z.string().trim().max(5000).optional(),
  actualBehavior: z.string().trim().max(5000).optional(),
  environment: z.string().trim().max(300).optional(),
  stackTrace: z.string().trim().max(25000).optional(),
  resolutionNotes: z.string().trim().max(5000).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(5000),
});

async function assertAssigneeInProject(
  projectId: string,
  assigneeId: string | null | undefined
): Promise<void> {
  if (!assigneeId) return;
  const db = getDatabase();
  const [member] = await db
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, assigneeId)))
    .limit(1);

  if (!member) {
    throw new AppError('Assignee must be a member of this project', 400, 'INVALID_ASSIGNEE');
  }
}

async function assertMilestoneInProject(
  projectId: string,
  milestoneId: string | null | undefined
): Promise<void> {
  if (!milestoneId) return;
  const db = getDatabase();
  const [ms] = await db
    .select({ id: milestones.id })
    .from(milestones)
    .where(and(eq(milestones.id, milestoneId), eq(milestones.projectId, projectId)))
    .limit(1);

  if (!ms) {
    throw new AppError('Milestone does not belong to this project', 400, 'INVALID_MILESTONE');
  }
}

async function getBugOrThrow(bugId: string) {
  const db = getDatabase();
  const [bug] = await db.select().from(bugs).where(eq(bugs.id, bugId)).limit(1);
  if (!bug) {
    throw new AppError('Bug not found', 404, 'NOT_FOUND');
  }
  return bug;
}

export async function listProjectBugs(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  const role = await assertProjectRole(projectId, req.user.id, [
    'Owner',
    'Admin',
    'Member',
    'Viewer',
  ]);

  const severityFilter =
    typeof req.query.severity === 'string' && req.query.severity ? req.query.severity : null;
  const statusFilter =
    typeof req.query.status === 'string' && req.query.status ? req.query.status : null;
  const assigneeFilter =
    typeof req.query.assigneeId === 'string' && req.query.assigneeId ? req.query.assigneeId : null;
  const milestoneFilter =
    typeof req.query.milestoneId === 'string' && req.query.milestoneId
      ? req.query.milestoneId
      : null;
  const qFilter =
    typeof req.query.q === 'string' && req.query.q.trim()
      ? req.query.q.trim().toLowerCase()
      : null;

  const db = getDatabase();
  const [bugRows, memberUsers, projectMilestones] = await Promise.all([
    db.select().from(bugs).where(eq(bugs.projectId, projectId)).orderBy(desc(bugs.updatedAt)),
    db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        avatarUrl: users.avatarUrl,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(eq(projectMembers.projectId, projectId)),
    db
      .select({ id: milestones.id, title: milestones.title })
      .from(milestones)
      .where(eq(milestones.projectId, projectId)),
  ]);

  const userMap = new Map(memberUsers.map((u) => [u.id, u]));
  const milestoneMap = new Map(projectMilestones.map((m) => [m.id, m]));

  const summary = {
    total: bugRows.length,
    open: bugRows.filter((b) => b.status === 'Open' || b.status === 'Triaged' || b.status === 'In Progress').length,
    critical: bugRows.filter((b) => b.severity === 'Critical' && b.status !== 'Closed' && b.status !== 'Resolved').length,
    high: bugRows.filter((b) => b.severity === 'High' && b.status !== 'Closed' && b.status !== 'Resolved').length,
    resolvedOrClosed: bugRows.filter((b) => b.status === 'Resolved' || b.status === 'Closed').length,
  };

  const filtered = bugRows.filter((bug) => {
    if (severityFilter && bug.severity !== severityFilter) return false;
    if (statusFilter && bug.status !== statusFilter) return false;
    if (assigneeFilter && bug.assigneeId !== assigneeFilter) return false;
    if (milestoneFilter && bug.milestoneId !== milestoneFilter) return false;
    if (
      qFilter &&
      !bug.title.toLowerCase().includes(qFilter) &&
      !bug.issueKey.toLowerCase().includes(qFilter) &&
      !bug.environment.toLowerCase().includes(qFilter)
    ) {
      return false;
    }
    return true;
  });

  res.status(200).json({
    userRole: role,
    summary,
    bugs: filtered.map((bug) => ({
      id: bug.id,
      projectId: bug.projectId,
      issueKey: bug.issueKey,
      title: bug.title,
      severity: bug.severity,
      status: bug.status,
      environment: bug.environment,
      assignee: bug.assigneeId ? (userMap.get(bug.assigneeId) ?? null) : null,
      milestone: bug.milestoneId ? (milestoneMap.get(bug.milestoneId) ?? null) : null,
      dueDate: bug.dueDate ? bug.dueDate.toISOString() : null,
      createdBy: bug.createdBy,
      createdAt: bug.createdAt.toISOString(),
      updatedAt: bug.updatedAt.toISOString(),
    })),
  });
}

export async function createBug(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin', 'Member']);

  const parsed = createBugSchema.parse(req.body);
  await Promise.all([
    assertAssigneeInProject(projectId, parsed.assigneeId),
    assertMilestoneInProject(projectId, parsed.milestoneId),
  ]);

  const db = getDatabase();
  const created = await db.transaction(async (tx) => {
    const issueKey = await allocateNextIssueKey(tx, projectId);
    const [bug] = await tx
      .insert(bugs)
      .values({
        projectId,
        issueKey,
        title: parsed.title,
        severity: parsed.severity,
        status: parsed.status,
        stepsToReproduce: parsed.stepsToReproduce,
        expectedBehavior: parsed.expectedBehavior,
        actualBehavior: parsed.actualBehavior,
        environment: parsed.environment,
        stackTrace: parsed.stackTrace,
        resolutionNotes: parsed.resolutionNotes,
        assigneeId: parsed.assigneeId ?? null,
        milestoneId: parsed.milestoneId ?? null,
        dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null,
        createdBy: req.user!.id,
      })
      .returning();

    await recordActivity(tx, {
      projectId,
      actorId: req.user!.id,
      actionType: 'bug_reported',
      entityType: 'bug',
      entityId: bug.id,
      metadataJson: { issueKey: bug.issueKey, title: bug.title, severity: bug.severity },
    });

    if (bug.assigneeId && bug.assigneeId !== req.user!.id) {
      await tx.insert(notifications).values({
        userId: bug.assigneeId,
        projectId,
        type: 'bug_assigned',
        title: `@${req.user!.username} assigned you to ${bug.issueKey}: ${bug.title}`,
        linkPath: `/projects/${projectId}/bugs?bugId=${bug.id}`,
      });
    }

    return bug;
  });

  sseHub.publishToProject(projectId, {
    type: 'bug_changed',
    projectId,
    data: { bugId: created.id, issueKey: created.issueKey },
  });
  if (created.assigneeId && created.assigneeId !== req.user.id) {
    sseHub.publishToUsers([created.assigneeId], {
      type: 'notification_created',
      projectId,
    });
  }

  res.status(201).json({
    bug: {
      id: created.id,
      projectId: created.projectId,
      issueKey: created.issueKey,
      title: created.title,
      severity: created.severity,
      status: created.status,
      stepsToReproduce: created.stepsToReproduce,
      expectedBehavior: created.expectedBehavior,
      actualBehavior: created.actualBehavior,
      environment: created.environment,
      stackTrace: created.stackTrace,
      resolutionNotes: created.resolutionNotes,
      assigneeId: created.assigneeId,
      milestoneId: created.milestoneId,
      dueDate: created.dueDate ? created.dueDate.toISOString() : null,
      createdBy: created.createdBy,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    },
  });
}

export async function getBugDetail(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const bugId = uuidSchema.parse(req.params.bugId);
  const bug = await getBugOrThrow(bugId);
  const role = await assertProjectRole(bug.projectId, req.user.id, [
    'Owner',
    'Admin',
    'Member',
    'Viewer',
  ]);

  const db = getDatabase();
  const [assigneeRows, milestoneRows, commentRows, linkRows, activityRows, reporterRows] =
    await Promise.all([
      bug.assigneeId
        ? db
            .select({ id: users.id, name: users.name, username: users.username })
            .from(users)
            .where(eq(users.id, bug.assigneeId))
            .limit(1)
        : Promise.resolve([]),
      bug.milestoneId
        ? db
            .select({ id: milestones.id, title: milestones.title })
            .from(milestones)
            .where(eq(milestones.id, bug.milestoneId))
            .limit(1)
        : Promise.resolve([]),
      db
        .select({
          id: comments.id,
          body: comments.body,
          createdAt: comments.createdAt,
          authorId: users.id,
          authorName: users.name,
          authorUsername: users.username,
        })
        .from(comments)
        .innerJoin(users, eq(comments.authorId, users.id))
        .where(and(eq(comments.entityType, 'bug'), eq(comments.entityId, bug.id)))
        .orderBy(comments.createdAt),
      db
        .select()
        .from(issueGithubLinks)
        .where(and(eq(issueGithubLinks.entityType, 'bug'), eq(issueGithubLinks.entityId, bug.id)))
        .orderBy(desc(issueGithubLinks.createdAt)),
      db
        .select({
          id: activityLogs.id,
          actionType: activityLogs.actionType,
          metadataJson: activityLogs.metadataJson,
          createdAt: activityLogs.createdAt,
          actorUsername: users.username,
        })
        .from(activityLogs)
        .innerJoin(users, eq(activityLogs.actorId, users.id))
        .where(and(eq(activityLogs.entityType, 'bug'), eq(activityLogs.entityId, bug.id)))
        .orderBy(desc(activityLogs.createdAt))
        .limit(20),
      db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(eq(users.id, bug.createdBy))
        .limit(1),
    ]);

  res.status(200).json({
    userRole: role,
    bug: {
      id: bug.id,
      projectId: bug.projectId,
      issueKey: bug.issueKey,
      title: bug.title,
      severity: bug.severity,
      status: bug.status,
      stepsToReproduce: bug.stepsToReproduce,
      expectedBehavior: bug.expectedBehavior,
      actualBehavior: bug.actualBehavior,
      environment: bug.environment,
      stackTrace: bug.stackTrace,
      resolutionNotes: bug.resolutionNotes,
      assignee: assigneeRows[0] ?? null,
      milestone: milestoneRows[0] ?? null,
      reporter: reporterRows[0] ?? null,
      dueDate: bug.dueDate ? bug.dueDate.toISOString() : null,
      createdBy: bug.createdBy,
      createdAt: bug.createdAt.toISOString(),
      updatedAt: bug.updatedAt.toISOString(),
    },
    githubLinks: linkRows.map((l) => ({
      id: l.id,
      linkType: l.linkType,
      externalRef: l.externalRef,
      title: l.title,
      url: l.url,
      author: l.author,
      createdAt: l.createdAt.toISOString(),
    })),
    comments: commentRows.map((c) => ({
      id: c.id,
      body: c.body,
      authorId: c.authorId,
      authorName: c.authorName,
      authorUsername: c.authorUsername,
      createdAt: c.createdAt.toISOString(),
    })),
    activity: activityRows.map((a) => ({
      id: a.id,
      actionType: a.actionType,
      metadataJson: a.metadataJson,
      actorUsername: a.actorUsername,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}

export async function updateBug(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const bugId = uuidSchema.parse(req.params.bugId);
  const existing = await getBugOrThrow(bugId);
  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member']);

  const parsed = updateBugSchema.parse(req.body);
  if (parsed.assigneeId !== undefined) {
    await assertAssigneeInProject(existing.projectId, parsed.assigneeId);
  }
  if (parsed.milestoneId !== undefined) {
    await assertMilestoneInProject(existing.projectId, parsed.milestoneId);
  }

  const db = getDatabase();
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(bugs)
      .set({
        ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        ...(parsed.severity !== undefined ? { severity: parsed.severity } : {}),
        ...(parsed.status !== undefined ? { status: parsed.status } : {}),
        ...(parsed.stepsToReproduce !== undefined
          ? { stepsToReproduce: parsed.stepsToReproduce }
          : {}),
        ...(parsed.expectedBehavior !== undefined
          ? { expectedBehavior: parsed.expectedBehavior }
          : {}),
        ...(parsed.actualBehavior !== undefined ? { actualBehavior: parsed.actualBehavior } : {}),
        ...(parsed.environment !== undefined ? { environment: parsed.environment } : {}),
        ...(parsed.stackTrace !== undefined ? { stackTrace: parsed.stackTrace } : {}),
        ...(parsed.resolutionNotes !== undefined
          ? { resolutionNotes: parsed.resolutionNotes }
          : {}),
        ...(parsed.assigneeId !== undefined ? { assigneeId: parsed.assigneeId } : {}),
        ...(parsed.milestoneId !== undefined ? { milestoneId: parsed.milestoneId } : {}),
        ...(parsed.dueDate !== undefined
          ? { dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(bugs.id, bugId))
      .returning();

    await recordActivity(tx, {
      projectId: existing.projectId,
      actorId: req.user!.id,
      actionType: 'bug_updated',
      entityType: 'bug',
      entityId: row.id,
      metadataJson: {
        issueKey: row.issueKey,
        status: row.status,
        severity: row.severity,
      },
    });

    if (
      parsed.assigneeId &&
      parsed.assigneeId !== existing.assigneeId &&
      parsed.assigneeId !== req.user!.id
    ) {
      await tx.insert(notifications).values({
        userId: parsed.assigneeId,
        projectId: existing.projectId,
        type: 'bug_assigned',
        title: `@${req.user!.username} assigned you to ${row.issueKey}: ${row.title}`,
        linkPath: `/projects/${existing.projectId}/bugs?bugId=${row.id}`,
      });
    }

    return row;
  });

  sseHub.publishToProject(existing.projectId, {
    type: 'bug_changed',
    projectId: existing.projectId,
    data: { bugId: updated.id, issueKey: updated.issueKey },
  });
  if (
    parsed.assigneeId &&
    parsed.assigneeId !== existing.assigneeId &&
    parsed.assigneeId !== req.user.id
  ) {
    sseHub.publishToUsers([parsed.assigneeId], {
      type: 'notification_created',
      projectId: existing.projectId,
    });
  }

  res.status(200).json({
    bug: {
      id: updated.id,
      issueKey: updated.issueKey,
      title: updated.title,
      severity: updated.severity,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}

export async function deleteBug(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const bugId = uuidSchema.parse(req.params.bugId);
  const existing = await getBugOrThrow(bugId);
  const role = await assertProjectRole(existing.projectId, req.user.id, [
    'Owner',
    'Admin',
    'Member',
  ]);

  if (role === 'Member' && existing.createdBy !== req.user.id) {
    throw new AppError('Members can only delete bugs they reported', 403, 'FORBIDDEN');
  }

  const db = getDatabase();
  await db.transaction(async (tx) => {
    await tx.delete(comments).where(and(eq(comments.entityType, 'bug'), eq(comments.entityId, bugId)));
    await tx.delete(bugs).where(eq(bugs.id, bugId));
    await recordActivity(tx, {
      projectId: existing.projectId,
      actorId: req.user!.id,
      actionType: 'bug_deleted',
      entityType: 'bug',
      entityId: bugId,
      metadataJson: { issueKey: existing.issueKey, title: existing.title },
    });
  });

  sseHub.publishToProject(existing.projectId, {
    type: 'bug_changed',
    projectId: existing.projectId,
    data: { bugId, deleted: true },
  });

  res.status(200).json({ ok: true });
}

export async function addBugComment(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const bugId = uuidSchema.parse(req.params.bugId);
  const bug = await getBugOrThrow(bugId);
  await assertProjectRole(bug.projectId, req.user.id, ['Owner', 'Admin', 'Member', 'Viewer']);

  const parsed = createCommentSchema.parse(req.body);
  const db = getDatabase();

  const mentionMatches = [...parsed.body.matchAll(/(?:^|\s)@([a-zA-Z0-9_]{3,24})\b/g)].map((m) =>
    m[1].toLowerCase()
  );
  const uniqueUsernames = [...new Set(mentionMatches)];

  const notifiedUsers: string[] = [];
  const created = await db.transaction(async (tx) => {
    const [comment] = await tx
      .insert(comments)
      .values({
        projectId: bug.projectId,
        entityType: 'bug',
        entityId: bug.id,
        authorId: req.user!.id,
        body: parsed.body,
      })
      .returning();

    await recordActivity(tx, {
      projectId: bug.projectId,
      actorId: req.user!.id,
      actionType: 'bug_commented',
      entityType: 'bug',
      entityId: bug.id,
      metadataJson: { issueKey: bug.issueKey },
    });

    if (uniqueUsernames.length > 0) {
      const members = await tx
        .select({ id: users.id, username: users.username })
        .from(projectMembers)
        .innerJoin(users, eq(projectMembers.userId, users.id))
        .where(eq(projectMembers.projectId, bug.projectId));

      for (const member of members) {
        if (uniqueUsernames.includes(member.username.toLowerCase()) && member.id !== req.user!.id) {
          await tx.insert(notifications).values({
            userId: member.id,
            projectId: bug.projectId,
            type: 'mention',
            title: `@${req.user!.username} mentioned you on ${bug.issueKey}: ${bug.title}`,
            linkPath: `/projects/${bug.projectId}/bugs?bugId=${bug.id}`,
          });
          notifiedUsers.push(member.id);
        }
      }
    }

    return comment;
  });

  sseHub.publishToProject(bug.projectId, {
    type: 'comment_added',
    projectId: bug.projectId,
    data: { entityType: 'bug', entityId: bug.id },
  });
  if (notifiedUsers.length > 0) {
    sseHub.publishToUsers(notifiedUsers, {
      type: 'notification_created',
      projectId: bug.projectId,
    });
  }

  res.status(201).json({
    comment: {
      id: created.id,
      body: created.body,
      authorId: req.user.id,
      authorName: req.user.name,
      authorUsername: req.user.username,
      createdAt: created.createdAt.toISOString(),
    },
  });
}
