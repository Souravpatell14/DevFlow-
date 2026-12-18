import { and, eq, sql } from 'drizzle-orm';
import { getDatabase, type AppDatabase } from '../../database/index.js';
import { activityLogs, projectMembers, projects } from '../../database/schema.js';
import type { ProjectRole } from '../../middleware/auth.js';
import { AppError } from '../../middleware/errorHandler.js';

export type DbExecutor = Pick<AppDatabase, 'select' | 'insert' | 'update' | 'delete' | 'execute'>;

export async function assertProjectRole(
  projectId: string,
  userId: string,
  allowedRoles: ProjectRole[],
  db: DbExecutor = getDatabase()
): Promise<ProjectRole> {
  const [membership] = await db
    .select({ role: projectMembers.role })
    .from(projectMembers)
    .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
    .limit(1);

  if (!membership) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }

  const role = membership.role as ProjectRole;
  if (!allowedRoles.includes(role)) {
    throw new AppError('Insufficient project permissions', 403, 'FORBIDDEN');
  }

  return role;
}

export async function allocateNextIssueKey(
  tx: DbExecutor,
  projectId: string
): Promise<string> {
  const updated = await tx
    .update(projects)
    .set({
      nextIssueNumber: sql`${projects.nextIssueNumber} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(projects.id, projectId))
    .returning({
      key: projects.key,
      nextIssueNumber: projects.nextIssueNumber,
    });

  const row = updated[0];
  if (!row) {
    throw new AppError('Project not found', 404, 'NOT_FOUND');
  }

  const assignedNumber = row.nextIssueNumber - 1;
  return `${row.key}-${assignedNumber}`;
}

export async function recordActivity(
  tx: DbExecutor,
  params: {
    projectId: string;
    actorId: string;
    actionType: string;
    entityType: string;
    entityId: string;
    metadataJson?: Record<string, unknown>;
  }
): Promise<void> {
  await tx.insert(activityLogs).values({
    projectId: params.projectId,
    actorId: params.actorId,
    actionType: params.actionType,
    entityType: params.entityType,
    entityId: params.entityId,
    metadataJson: params.metadataJson ?? {},
  });
}
