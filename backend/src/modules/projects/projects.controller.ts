import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  activityLogs,
  bugs,
  milestones,
  projectMembers,
  projects,
  tasks,
  users,
} from '../../database/schema.js';
import type { ProjectRole } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';
import { assertProjectRole, recordActivity } from './projectAccess.js';

const projectKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, 'Project key must be at least 2 characters')
  .max(8, 'Project key must be at most 8 characters')
  .regex(/^[A-Z0-9]+$/, 'Project key must contain only uppercase letters and numbers');

const projectStatusSchema = z.enum(['Active', 'On Hold', 'Archived']);

const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(80),
  key: projectKeySchema,
  description: z.string().trim().max(2000).optional().default(''),
  techStack: z.array(z.string().trim().min(1).max(32)).max(12).optional().default([]),
  status: projectStatusSchema.optional().default('Active'),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  techStack: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  status: projectStatusSchema.optional(),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['Admin', 'Member', 'Viewer']),
});

const uuidParamSchema = z.string().uuid('Invalid identifier format');

export async function listProjects(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const statusFilter =
    typeof req.query.status === 'string' && req.query.status !== 'All'
      ? req.query.status
      : undefined;
  const searchQuery =
    typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const db = getDatabase();
  const memberships = await db
    .select({
      projectId: projectMembers.projectId,
      role: projectMembers.role,
    })
    .from(projectMembers)
    .where(eq(projectMembers.userId, req.user.id));

  if (memberships.length === 0) {
    res.status(200).json({ projects: [] });
    return;
  }

  const projectIds = memberships.map((m) => m.projectId);
  const roleByProject = new Map(memberships.map((m) => [m.projectId, m.role as ProjectRole]));

  const [projectRows, taskRows, bugRows, memberRows] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(inArray(projects.id, projectIds))
      .orderBy(desc(projects.createdAt)),
    db
      .select({ projectId: tasks.projectId, status: tasks.status })
      .from(tasks)
      .where(inArray(tasks.projectId, projectIds)),
    db
      .select({ projectId: bugs.projectId, status: bugs.status })
      .from(bugs)
      .where(inArray(bugs.projectId, projectIds)),
    db
      .select({ projectId: projectMembers.projectId, userId: projectMembers.userId })
      .from(projectMembers)
      .where(inArray(projectMembers.projectId, projectIds)),
  ]);

  const filtered = projectRows
    .filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (
        searchQuery &&
        !p.name.toLowerCase().includes(searchQuery) &&
        !p.key.toLowerCase().includes(searchQuery)
      ) {
        return false;
      }
      return true;
    })
    .map((p) => {
      const pTasks = taskRows.filter((t) => t.projectId === p.id);
      const completedTasks = pTasks.filter((t) => t.status === 'Done').length;
      const openBugs = bugRows.filter(
        (b) => b.projectId === p.id && b.status !== 'Resolved' && b.status !== 'Closed'
      ).length;
      const memberCount = memberRows.filter((m) => m.projectId === p.id).length;

      return {
        id: p.id,
        name: p.name,
        key: p.key,
        description: p.description,
        techStack: p.techStack,
        status: p.status,
        githubRepo: p.githubRepo,
        userRole: roleByProject.get(p.id) ?? 'Viewer',
        totalTasks: pTasks.length,
        completedTasks,
        progressPercent:
          pTasks.length > 0 ? Math.round((completedTasks / pTasks.length) * 100) : 0,
        openBugs,
        memberCount,
        createdAt: p.createdAt.toISOString(),
      };
    });

  res.status(200).json({ projects: filtered });
}

export async function createProject(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const input = createProjectSchema.parse(req.body);
  const db = getDatabase();

  const [existing] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.key, input.key))
    .limit(1);

  if (existing) {
    throw new AppError(
      `Project key "${input.key}" is already in use`,
      409,
      'PROJECT_KEY_CONFLICT'
    );
  }

  const userId = req.user.id;
  const created = await db.transaction(async (tx) => {
    const [proj] = await tx
      .insert(projects)
      .values({
        name: input.name,
        key: input.key,
        description: input.description,
        techStack: input.techStack,
        status: input.status,
        ownerId: userId,
      })
      .returning();

    if (!proj) {
      throw new AppError('Failed to create project', 500, 'INTERNAL_ERROR');
    }

    await tx.insert(projectMembers).values({
      projectId: proj.id,
      userId,
      role: 'Owner',
    });

    await recordActivity(tx, {
      projectId: proj.id,
      actorId: userId,
      actionType: 'project_created',
      entityType: 'project',
      entityId: proj.id,
      metadataJson: { summary: `created project ${proj.name} (${proj.key})` },
    });

    return proj;
  });

  res.status(201).json({
    project: {
      id: created.id,
      name: created.name,
      key: created.key,
      description: created.description,
      techStack: created.techStack,
      status: created.status,
      githubRepo: created.githubRepo,
      userRole: 'Owner' as ProjectRole,
      totalTasks: 0,
      completedTasks: 0,
      progressPercent: 0,
      openBugs: 0,
      memberCount: 1,
      createdAt: created.createdAt.toISOString(),
    },
  });
}

export async function getProjectOverview(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const db = getDatabase();
  const userRole = await assertProjectRole(
    projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member', 'Viewer'],
    db
  );

  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  if (!project) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }

  const [projectTasks, projectBugs, projectMilestones, members, recentActivity] = await Promise.all([
    db.select().from(tasks).where(eq(tasks.projectId, projectId)),
    db.select().from(bugs).where(eq(bugs.projectId, projectId)),
    db
      .select()
      .from(milestones)
      .where(eq(milestones.projectId, projectId))
      .orderBy(milestones.dueDate),
    db
      .select({
        id: users.id,
        name: users.name,
        username: users.username,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: projectMembers.role,
        joinedAt: projectMembers.joinedAt,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .where(eq(projectMembers.projectId, projectId)),
    db
      .select({
        id: activityLogs.id,
        actionType: activityLogs.actionType,
        entityType: activityLogs.entityType,
        entityId: activityLogs.entityId,
        metadataJson: activityLogs.metadataJson,
        createdAt: activityLogs.createdAt,
        actorUsername: users.username,
        actorName: users.name,
      })
      .from(activityLogs)
      .innerJoin(users, eq(activityLogs.actorId, users.id))
      .where(eq(activityLogs.projectId, projectId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(15),
  ]);

  const completedTasks = projectTasks.filter((t) => t.status === 'Done').length;
  const openTasks = projectTasks.length - completedTasks;
  const openBugs = projectBugs.filter(
    (b) => b.status !== 'Resolved' && b.status !== 'Closed'
  ).length;

  const milestonesWithProgress = projectMilestones.map((m) => {
    const mTasks = projectTasks.filter((t) => t.milestoneId === m.id);
    const mBugs = projectBugs.filter((b) => b.milestoneId === m.id);
    const totalItems = mTasks.length + mBugs.length;
    const completedItems =
      mTasks.filter((t) => t.status === 'Done').length +
      mBugs.filter((b) => b.status === 'Resolved' || b.status === 'Closed').length;

    return {
      id: m.id,
      projectId: m.projectId,
      title: m.title,
      description: m.description,
      dueDate: m.dueDate ? m.dueDate.toISOString() : null,
      status: m.status,
      totalItems,
      completedItems,
      progressPercent: totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0,
      createdAt: m.createdAt.toISOString(),
    };
  });

  res.status(200).json({
    project: {
      id: project.id,
      name: project.name,
      key: project.key,
      description: project.description,
      techStack: project.techStack,
      status: project.status,
      githubRepo: project.githubRepo,
      userRole,
      createdAt: project.createdAt.toISOString(),
    },
    metrics: {
      completionPercent:
        projectTasks.length > 0 ? Math.round((completedTasks / projectTasks.length) * 100) : 0,
      totalTasks: projectTasks.length,
      openTasks,
      completedTasks,
      openBugs,
    },
    milestones: milestonesWithProgress,
    members: members.map((m) => ({
      ...m,
      joinedAt: m.joinedAt.toISOString(),
    })),
    recentActivity: recentActivity.map((a) => ({
      id: a.id,
      actionType: a.actionType,
      entityType: a.entityType,
      entityId: a.entityId,
      metadataJson: a.metadataJson,
      actorUsername: a.actorUsername,
      actorName: a.actorName,
      createdAt: a.createdAt.toISOString(),
    })),
  });
}

export async function updateProject(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const input = updateProjectSchema.parse(req.body);
  const db = getDatabase();

  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin'], db);

  const [updated] = await db
    .update(projects)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.techStack !== undefined ? { techStack: input.techStack } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId))
    .returning();

  if (!updated) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }

  await recordActivity(db, {
    projectId: updated.id,
    actorId: req.user.id,
    actionType: 'project_updated',
    entityType: 'project',
    entityId: updated.id,
    metadataJson: { summary: `updated settings for ${updated.name}` },
  });

  res.status(200).json({
    project: {
      id: updated.id,
      name: updated.name,
      key: updated.key,
      description: updated.description,
      techStack: updated.techStack,
      status: updated.status,
      githubRepo: updated.githubRepo,
    },
  });
}

export async function deleteProject(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const db = getDatabase();
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin'], db);

  const deleted = await db
    .delete(projects)
    .where(eq(projects.id, projectId))
    .returning({ id: projects.id });

  if (deleted.length === 0) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({ ok: true });
}

export async function listProjectMembers(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const db = getDatabase();
  const userRole = await assertProjectRole(
    projectId,
    req.user.id,
    ['Owner', 'Admin', 'Member', 'Viewer'],
    db
  );

  const members = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      email: users.email,
      avatarUrl: users.avatarUrl,
      role: projectMembers.role,
      joinedAt: projectMembers.joinedAt,
    })
    .from(projectMembers)
    .innerJoin(users, eq(projectMembers.userId, users.id))
    .where(eq(projectMembers.projectId, projectId));

  res.status(200).json({
    userRole,
    members: members.map((m) => ({
      ...m,
      joinedAt: m.joinedAt.toISOString(),
    })),
  });
}

export async function updateProjectMemberRole(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const targetUserId = uuidParamSchema.parse(req.params.userId);
  const input = updateMemberRoleSchema.parse(req.body);
  const db = getDatabase();

  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin'], db);

  const [target] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)))
    .limit(1);

  if (!target) {
    throw new AppError('Project member not found', 404, 'NOT_FOUND');
  }

  if (target.role === 'Owner') {
    const owners = await db
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, 'Owner')));

    if (owners.length <= 1) {
      throw new AppError(
        'Cannot change role of the sole project Owner',
        400,
        'SOLE_OWNER_PROTECTED'
      );
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(projectMembers)
      .set({ role: input.role })
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)));

    // Revoke stale JWTs for target user so role changes apply immediately
    await tx
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, targetUserId));
  });

  res.status(200).json({ ok: true, role: input.role });
}

export async function removeProjectMember(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidParamSchema.parse(req.params.projectId);
  const targetUserId = uuidParamSchema.parse(req.params.userId);
  const db = getDatabase();

  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin'], db);

  const [target] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)))
    .limit(1);

  if (!target) {
    throw new AppError('Project member not found', 404, 'NOT_FOUND');
  }

  if (target.role === 'Owner') {
    const owners = await db
      .select({ userId: projectMembers.userId })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.role, 'Owner')));

    if (owners.length <= 1) {
      throw new AppError('Cannot remove the sole project Owner', 400, 'SOLE_OWNER_PROTECTED');
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, targetUserId)));

    await tx
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, targetUserId));
  });

  res.status(200).json({ ok: true });
}
