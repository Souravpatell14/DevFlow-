import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  activityLogs,
  comments,
  issueGithubLinks,
  milestones,
  notifications,
  projectMembers,
  subtasks,
  tasks,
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
const taskStatusSchema = z.enum(['Backlog', 'To Do', 'In Progress', 'In Review', 'Done']);
const taskPrioritySchema = z.enum(['Urgent', 'High', 'Medium', 'Low']);

const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(180),
  description: z.string().trim().max(10000).optional().default(''),
  status: taskStatusSchema.optional().default('To Do'),
  priority: taskPrioritySchema.optional().default('Medium'),
  labels: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
  assigneeId: z.string().uuid().nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
});

const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(10000).optional(),
  status: taskStatusSchema.optional(),
  priority: taskPrioritySchema.optional(),
  labels: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  milestoneId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  position: z.number().int().min(0).optional(),
});

const createSubtasksSchema = z.object({
  titles: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
});

const updateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  isCompleted: z.boolean().optional(),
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

export async function listProjectTasks(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidSchema.parse(req.params.projectId);
  const db = getDatabase();
  const userRole = await assertProjectRole(
    projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member', 'Viewer'],
    db
  );

  const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
  const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority : '';
  const assigneeFilter = typeof req.query.assigneeId === 'string' ? req.query.assigneeId : '';
  const milestoneFilter = typeof req.query.milestoneId === 'string' ? req.query.milestoneId : '';
  const labelFilter = typeof req.query.label === 'string' ? req.query.label.toLowerCase() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const [taskRows, projectUsers, projectMilestones] = await Promise.all([
    db
      .select()
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(asc(tasks.position), desc(tasks.createdAt)),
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
    db.select().from(milestones).where(eq(milestones.projectId, projectId)),
  ]);

  const taskIds = taskRows.map((t) => t.id);
  const [subtaskRows, linkRows] =
    taskIds.length > 0
      ? await Promise.all([
          db.select().from(subtasks).where(inArray(subtasks.taskId, taskIds)),
          db
            .select({ entityId: issueGithubLinks.entityId })
            .from(issueGithubLinks)
            .where(
              and(
                eq(issueGithubLinks.entityType, 'task'),
                inArray(issueGithubLinks.entityId, taskIds)
              )
            ),
        ])
      : [[], []];

  const userMap = new Map(projectUsers.map((u) => [u.id, u]));
  const milestoneMap = new Map(projectMilestones.map((m) => [m.id, m]));

  const filtered = taskRows
    .filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (assigneeFilter && t.assigneeId !== assigneeFilter) return false;
      if (milestoneFilter && t.milestoneId !== milestoneFilter) return false;
      if (labelFilter && !t.labels.some((l) => l.toLowerCase() === labelFilter)) return false;
      if (
        q &&
        !t.title.toLowerCase().includes(q) &&
        !t.issueKey.toLowerCase().includes(q) &&
        !t.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    })
    .map((t) => {
      const tSubtasks = subtaskRows.filter((s) => s.taskId === t.id);
      const completedSubtasks = tSubtasks.filter((s) => s.isCompleted).length;
      const linkedGithubCount = linkRows.filter((l) => l.entityId === t.id).length;

      return {
        id: t.id,
        projectId: t.projectId,
        issueKey: t.issueKey,
        title: t.title,
        description: t.description,
        status: t.status,
        priority: t.priority,
        labels: t.labels,
        assignee: t.assigneeId ? userMap.get(t.assigneeId) ?? null : null,
        milestone: t.milestoneId
          ? {
              id: t.milestoneId,
              title: milestoneMap.get(t.milestoneId)?.title ?? '',
            }
          : null,
        dueDate: t.dueDate ? t.dueDate.toISOString() : null,
        position: t.position,
        createdBy: t.createdBy,
        subtaskCount: tSubtasks.length,
        completedSubtaskCount: completedSubtasks,
        linkedGithubCount,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      };
    });

  res.status(200).json({ userRole, tasks: filtered });
}

export async function createTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidSchema.parse(req.params.projectId);
  const input = createTaskSchema.parse(req.body);
  const db = getDatabase();

  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);
  await assertAssigneeInProject(projectId, input.assigneeId);
  await assertMilestoneInProject(projectId, input.milestoneId);

  const actorId = req.user.id;
  const created = await db.transaction(async (tx) => {
    const issueKey = await allocateNextIssueKey(tx, projectId);
    const existingInStatus = await tx
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.status, input.status)));

    const [task] = await tx
      .insert(tasks)
      .values({
        projectId,
        issueKey,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        labels: input.labels,
        assigneeId: input.assigneeId ?? null,
        milestoneId: input.milestoneId ?? null,
        dueDate: input.dueDate ? new Date(input.dueDate) : null,
        position: existingInStatus.length,
        createdBy: actorId,
      })
      .returning();

    if (!task) {
      throw new AppError('Failed to create task', 500, 'INTERNAL_ERROR');
    }

    await recordActivity(tx, {
      projectId,
      actorId,
      actionType: 'task_created',
      entityType: 'task',
      entityId: task.id,
      metadataJson: {
        issueKey: task.issueKey,
        summary: `created task "${task.title}"`,
      },
    });

    if (task.assigneeId && task.assigneeId !== actorId) {
      await tx.insert(notifications).values({
        userId: task.assigneeId,
        projectId,
        type: 'assignment',
        title: `Assigned you to ${task.issueKey}: ${task.title}`,
        linkPath: `/projects/${projectId}/tasks?taskId=${task.id}`,
      });
    }

    return task;
  });

  sseHub.publishToProject(projectId, {
    type: 'task_changed',
    projectId,
    data: { taskId: created.id, issueKey: created.issueKey },
  });
  if (created.assigneeId && created.assigneeId !== actorId) {
    sseHub.publishToUsers([created.assigneeId], {
      type: 'notification_created',
      projectId,
    });
  }

  res.status(201).json({
    task: {
      id: created.id,
      projectId: created.projectId,
      issueKey: created.issueKey,
      title: created.title,
      description: created.description,
      status: created.status,
      priority: created.priority,
      labels: created.labels,
      assigneeId: created.assigneeId,
      milestoneId: created.milestoneId,
      dueDate: created.dueDate ? created.dueDate.toISOString() : null,
      position: created.position,
      createdBy: created.createdBy,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    },
  });
}

export async function getTaskDetail(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const taskId = uuidSchema.parse(req.params.taskId);
  const db = getDatabase();

  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  const userRole = await assertProjectRole(
    task.projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member', 'Viewer'],
    db
  );

  const [taskSubtasks, githubLinks, taskComments, taskActivity, projectUsers, ms] =
    await Promise.all([
      db
        .select()
        .from(subtasks)
        .where(eq(subtasks.taskId, task.id))
        .orderBy(asc(subtasks.position)),
      db
        .select()
        .from(issueGithubLinks)
        .where(and(eq(issueGithubLinks.entityType, 'task'), eq(issueGithubLinks.entityId, task.id)))
        .orderBy(desc(issueGithubLinks.createdAt)),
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
        .where(and(eq(comments.entityType, 'task'), eq(comments.entityId, task.id)))
        .orderBy(asc(comments.createdAt)),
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
        .where(and(eq(activityLogs.entityType, 'task'), eq(activityLogs.entityId, task.id)))
        .orderBy(desc(activityLogs.createdAt))
        .limit(20),
      db
        .select({
          id: users.id,
          name: users.name,
          username: users.username,
        })
        .from(projectMembers)
        .innerJoin(users, eq(projectMembers.userId, users.id))
        .where(eq(projectMembers.projectId, task.projectId)),
      task.milestoneId
        ? db.select().from(milestones).where(eq(milestones.id, task.milestoneId)).limit(1)
        : Promise.resolve([]),
    ]);

  const assignee = task.assigneeId
    ? projectUsers.find((u) => u.id === task.assigneeId) ?? null
    : null;

  res.status(200).json({
    userRole,
    task: {
      id: task.id,
      projectId: task.projectId,
      issueKey: task.issueKey,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      labels: task.labels,
      assignee,
      milestone: ms[0] ? { id: ms[0].id, title: ms[0].title } : null,
      dueDate: task.dueDate ? task.dueDate.toISOString() : null,
      position: task.position,
      createdBy: task.createdBy,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    },
    subtasks: taskSubtasks,
    githubLinks: githubLinks.map((l) => ({
      ...l,
      createdAt: l.createdAt.toISOString(),
    })),
    comments: taskComments.map((c) => ({
      ...c,
      createdAt: c.createdAt.toISOString(),
    })),
    activity: taskActivity.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}

export async function updateTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const taskId = uuidSchema.parse(req.params.taskId);
  const input = updateTaskSchema.parse(req.body);
  const db = getDatabase();

  const [existing] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!existing) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);
  if (input.assigneeId !== undefined) {
    await assertAssigneeInProject(existing.projectId, input.assigneeId);
  }
  if (input.milestoneId !== undefined) {
    await assertMilestoneInProject(existing.projectId, input.milestoneId);
  }

  const actorId = req.user.id;
  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(tasks)
      .set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.labels !== undefined ? { labels: input.labels } : {}),
        ...(input.assigneeId !== undefined ? { assigneeId: input.assigneeId } : {}),
        ...(input.milestoneId !== undefined ? { milestoneId: input.milestoneId } : {}),
        ...(input.dueDate !== undefined
          ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
          : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();

    if (input.status && input.status !== existing.status) {
      await recordActivity(tx, {
        projectId: existing.projectId,
        actorId,
        actionType: 'task_status_changed',
        entityType: 'task',
        entityId: existing.id,
        metadataJson: {
          issueKey: existing.issueKey,
          summary: `moved ${existing.issueKey} from ${existing.status} to ${input.status}`,
        },
      });
    }

    if (input.assigneeId && input.assigneeId !== existing.assigneeId && input.assigneeId !== actorId) {
      await tx.insert(notifications).values({
        userId: input.assigneeId,
        projectId: existing.projectId,
        type: 'assignment',
        title: `Assigned you to ${existing.issueKey}: ${row!.title}`,
        linkPath: `/projects/${existing.projectId}/tasks?taskId=${existing.id}`,
      });
    }

    return row!;
  });

  sseHub.publishToProject(existing.projectId, {
    type: 'task_changed',
    projectId: existing.projectId,
    data: { taskId: updated.id, issueKey: updated.issueKey },
  });
  if (input.assigneeId && input.assigneeId !== existing.assigneeId && input.assigneeId !== actorId) {
    sseHub.publishToUsers([input.assigneeId], {
      type: 'notification_created',
      projectId: existing.projectId,
    });
  }

  res.status(200).json({
    task: {
      ...updated,
      dueDate: updated.dueDate ? updated.dueDate.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    },
  });
}

export async function deleteTask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const taskId = uuidSchema.parse(req.params.taskId);
  const db = getDatabase();

  const [existing] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!existing) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  const role = await assertProjectRole(
    existing.projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member'],
    db
  );

  // Members may delete only tasks they created
  if (role === 'Member' && existing.createdBy !== req.user.id) {
    throw new AppError('Members can only delete tasks they created', 403, 'FORBIDDEN');
  }

  await db.delete(tasks).where(eq(tasks.id, taskId));
  sseHub.publishToProject(existing.projectId, {
    type: 'task_changed',
    projectId: existing.projectId,
    data: { taskId, deleted: true },
  });
  res.status(200).json({ ok: true });
}

export async function addTaskSubtasks(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const taskId = uuidSchema.parse(req.params.taskId);
  const input = createSubtasksSchema.parse(req.body);
  const db = getDatabase();

  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(task.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);

  const existing = await db.select().from(subtasks).where(eq(subtasks.taskId, taskId));
  const startPos = existing.length;

  const inserted = await db
    .insert(subtasks)
    .values(
      input.titles.map((title, idx) => ({
        taskId,
        title,
        position: startPos + idx,
      }))
    )
    .returning();

  res.status(201).json({ subtasks: inserted });
}

export async function updateSubtask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const subtaskId = uuidSchema.parse(req.params.subtaskId);
  const input = updateSubtaskSchema.parse(req.body);
  const db = getDatabase();

  const [existing] = await db
    .select({
      id: subtasks.id,
      taskId: subtasks.taskId,
      projectId: tasks.projectId,
    })
    .from(subtasks)
    .innerJoin(tasks, eq(subtasks.taskId, tasks.id))
    .where(eq(subtasks.id, subtaskId))
    .limit(1);

  if (!existing) {
    throw new AppError('Subtask not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);

  const [updated] = await db
    .update(subtasks)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.isCompleted !== undefined ? { isCompleted: input.isCompleted } : {}),
    })
    .where(eq(subtasks.id, subtaskId))
    .returning();

  res.status(200).json({ subtask: updated });
}

export async function deleteSubtask(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const subtaskId = uuidSchema.parse(req.params.subtaskId);
  const db = getDatabase();

  const [existing] = await db
    .select({
      id: subtasks.id,
      projectId: tasks.projectId,
    })
    .from(subtasks)
    .innerJoin(tasks, eq(subtasks.taskId, tasks.id))
    .where(eq(subtasks.id, subtaskId))
    .limit(1);

  if (!existing) {
    throw new AppError('Subtask not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);
  await db.delete(subtasks).where(eq(subtasks.id, subtaskId));
  res.status(200).json({ ok: true });
}

export async function addTaskComment(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const taskId = uuidSchema.parse(req.params.taskId);
  const input = createCommentSchema.parse(req.body);
  const db = getDatabase();

  const [task] = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
  if (!task) {
    throw new AppError('Task not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(
    task.projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member', 'Viewer'],
    db
  );

  // Extract @username mentions
  const mentionMatches = Array.from(input.body.matchAll(/@([a-z0-9_]{3,30})/gi)).map((m) =>
    m[1]!.toLowerCase()
  );
  const uniqueMentions = Array.from(new Set(mentionMatches));

  const authorId = req.user.id;
  const authorUsername = req.user.username;
  const authorName = req.user.name;

  const notifiedUserIds: string[] = [];
  const created = await db.transaction(async (tx) => {
    const [commentRow] = await tx
      .insert(comments)
      .values({
        projectId: task.projectId,
        entityType: 'task',
        entityId: task.id,
        authorId,
        body: input.body,
      })
      .returning();

    await recordActivity(tx, {
      projectId: task.projectId,
      actorId: authorId,
      actionType: 'comment_added',
      entityType: 'task',
      entityId: task.id,
      metadataJson: {
        issueKey: task.issueKey,
        summary: `commented on ${task.issueKey}`,
      },
    });

    if (uniqueMentions.length > 0) {
      const members = await tx
        .select({ userId: users.id, username: users.username })
        .from(projectMembers)
        .innerJoin(users, eq(projectMembers.userId, users.id))
        .where(eq(projectMembers.projectId, task.projectId));

      const mentionedUsers = members.filter(
        (m) => uniqueMentions.includes(m.username.toLowerCase()) && m.userId !== authorId
      );

      if (mentionedUsers.length > 0) {
        await tx.insert(notifications).values(
          mentionedUsers.map((m) => ({
            userId: m.userId,
            projectId: task.projectId,
            type: 'mention',
            title: `@${authorUsername} mentioned you on ${task.issueKey}`,
            linkPath: `/projects/${task.projectId}/tasks?taskId=${task.id}`,
          }))
        );
        for (const m of mentionedUsers) {
          notifiedUserIds.push(m.userId);
        }
      }
    }

    return commentRow!;
  });

  sseHub.publishToProject(task.projectId, {
    type: 'comment_added',
    projectId: task.projectId,
    data: { entityType: 'task', entityId: task.id },
  });
  if (notifiedUserIds.length > 0) {
    sseHub.publishToUsers(notifiedUserIds, {
      type: 'notification_created',
      projectId: task.projectId,
    });
  }

  res.status(201).json({
    comment: {
      id: created.id,
      body: created.body,
      authorId,
      authorName,
      authorUsername,
      createdAt: created.createdAt.toISOString(),
    },
  });
}
