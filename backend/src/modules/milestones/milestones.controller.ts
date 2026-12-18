import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import { bugs, milestones, tasks } from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { assertProjectRole, recordActivity } from '../projects/projectAccess.js';

const uuidSchema = z.string().uuid('Invalid identifier format');

const createMilestoneSchema = z.object({
  title: z.string().trim().min(2, 'Title must be at least 2 characters').max(120),
  description: z.string().trim().max(1000).optional().default(''),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(['Active', 'Completed']).optional().default('Active'),
});

const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(['Active', 'Completed']).optional(),
});

export async function listProjectMilestones(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidSchema.parse(req.params.projectId);
  const db = getDatabase();
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin', 'Member', 'Viewer'], db);

  const [milestoneRows, projectTasks, projectBugs] = await Promise.all([
    db
      .select()
      .from(milestones)
      .where(eq(milestones.projectId, projectId))
      .orderBy(milestones.dueDate),
    db
      .select({ milestoneId: tasks.milestoneId, status: tasks.status })
      .from(tasks)
      .where(eq(tasks.projectId, projectId)),
    db
      .select({ milestoneId: bugs.milestoneId, status: bugs.status })
      .from(bugs)
      .where(eq(bugs.projectId, projectId)),
  ]);

  const result = milestoneRows.map((m) => {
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

  res.status(200).json({ milestones: result });
}

export async function createMilestone(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const projectId = uuidSchema.parse(req.params.projectId);
  const input = createMilestoneSchema.parse(req.body);
  const db = getDatabase();

  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);

  const [created] = await db
    .insert(milestones)
    .values({
      projectId,
      title: input.title,
      description: input.description,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      status: input.status,
    })
    .returning();

  if (!created) {
    throw new AppError('Failed to create milestone', 500, 'INTERNAL_ERROR');
  }

  await recordActivity(db, {
    projectId,
    actorId: req.user.id,
    actionType: 'milestone_created',
    entityType: 'milestone',
    entityId: created.id,
    metadataJson: { summary: `created milestone "${created.title}"` },
  });

  res.status(201).json({
    milestone: {
      id: created.id,
      projectId: created.projectId,
      title: created.title,
      description: created.description,
      dueDate: created.dueDate ? created.dueDate.toISOString() : null,
      status: created.status,
      totalItems: 0,
      completedItems: 0,
      progressPercent: 0,
      createdAt: created.createdAt.toISOString(),
    },
  });
}

export async function updateMilestone(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const milestoneId = uuidSchema.parse(req.params.milestoneId);
  const input = updateMilestoneSchema.parse(req.body);
  const db = getDatabase();

  const [existing] = await db
    .select()
    .from(milestones)
    .where(eq(milestones.id, milestoneId))
    .limit(1);

  if (!existing) {
    throw new AppError('Milestone not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);

  const [updated] = await db
    .update(milestones)
    .set({
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined
        ? { dueDate: input.dueDate ? new Date(input.dueDate) : null }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    })
    .where(eq(milestones.id, milestoneId))
    .returning();

  res.status(200).json({
    milestone: {
      id: updated!.id,
      projectId: updated!.projectId,
      title: updated!.title,
      description: updated!.description,
      dueDate: updated!.dueDate ? updated!.dueDate.toISOString() : null,
      status: updated!.status,
      createdAt: updated!.createdAt.toISOString(),
    },
  });
}

export async function deleteMilestone(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const milestoneId = uuidSchema.parse(req.params.milestoneId);
  const db = getDatabase();

  const [existing] = await db
    .select()
    .from(milestones)
    .where(eq(milestones.id, milestoneId))
    .limit(1);

  if (!existing) {
    throw new AppError('Milestone not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(existing.projectId, req.user.id, ['Owner', 'Admin', 'Member'], db);

  await db.delete(milestones).where(eq(milestones.id, milestoneId));
  res.status(200).json({ ok: true });
}
