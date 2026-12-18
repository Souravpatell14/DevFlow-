import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import {
  notifications,
  projectInvites,
  projectMembers,
  projects,
  users,
} from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { sseHub } from '../events/sseHub.js';
import { assertProjectRole, recordActivity } from '../projects/projectAccess.js';

const uuidSchema = z.string().uuid('Invalid identifier format');

const createInviteSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .transform((v) => v.toLowerCase())
    .nullable()
    .optional(),
  role: z.enum(['Admin', 'Member', 'Viewer']).optional().default('Member'),
  expiresInDays: z.number().int().min(1).max(30).optional().default(7),
});

function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export async function listProjectInvites(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin']);

  const db = getDatabase();
  const rows = await db
    .select({
      id: projectInvites.id,
      email: projectInvites.email,
      role: projectInvites.role,
      expiresAt: projectInvites.expiresAt,
      acceptedAt: projectInvites.acceptedAt,
      createdAt: projectInvites.createdAt,
      creatorUsername: users.username,
    })
    .from(projectInvites)
    .innerJoin(users, eq(projectInvites.createdBy, users.id))
    .where(eq(projectInvites.projectId, projectId))
    .orderBy(desc(projectInvites.createdAt))
    .limit(40);

  const now = Date.now();
  res.status(200).json({
    invites: rows.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      status: row.acceptedAt
        ? 'accepted'
        : row.expiresAt.getTime() <= now
          ? 'expired'
          : 'pending',
      createdByUsername: row.creatorUsername,
      expiresAt: row.expiresAt.toISOString(),
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function createProjectInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const projectId = uuidSchema.parse(req.params.projectId);
  await assertProjectRole(projectId, req.user.id, ['Owner', 'Admin']);

  const parsed = createInviteSchema.parse(req.body);
  const rawToken = randomBytes(24).toString('base64url');
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(Date.now() + parsed.expiresInDays * 24 * 60 * 60 * 1000);

  const db = getDatabase();
  const created = await db.transaction(async (tx) => {
    const [invite] = await tx
      .insert(projectInvites)
      .values({
        projectId,
        email: parsed.email ?? null,
        role: parsed.role,
        tokenHash,
        createdBy: req.user!.id,
        expiresAt,
      })
      .returning();

    await recordActivity(tx, {
      projectId,
      actorId: req.user!.id,
      actionType: 'invite_created',
      entityType: 'project',
      entityId: projectId,
      metadataJson: { role: invite.role, restrictedEmail: Boolean(invite.email) },
    });

    return invite;
  });

  res.status(201).json({
    invite: {
      id: created.id,
      email: created.email,
      role: created.role,
      status: 'pending',
      expiresAt: created.expiresAt.toISOString(),
      createdAt: created.createdAt.toISOString(),
    },
    invitePath: `/invite/${rawToken}`,
  });
}

export async function revokeInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const inviteId = uuidSchema.parse(req.params.inviteId);

  const db = getDatabase();
  const [invite] = await db
    .select()
    .from(projectInvites)
    .where(eq(projectInvites.id, inviteId))
    .limit(1);

  if (!invite) {
    throw new AppError('Invite not found', 404, 'NOT_FOUND');
  }

  await assertProjectRole(invite.projectId, req.user.id, ['Owner', 'Admin']);

  if (invite.acceptedAt) {
    throw new AppError('Accepted invites cannot be revoked', 400, 'INVITE_ALREADY_ACCEPTED');
  }

  await db.delete(projectInvites).where(eq(projectInvites.id, inviteId));
  res.status(200).json({ ok: true });
}

export async function previewInvite(req: Request, res: Response): Promise<void> {
  const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
  if (!token || token.length < 16) {
    throw new AppError('Invalid invite token', 404, 'INVITE_NOT_FOUND');
  }

  const tokenHash = hashInviteToken(token);
  const db = getDatabase();
  const [row] = await db
    .select({
      id: projectInvites.id,
      projectId: projectInvites.projectId,
      email: projectInvites.email,
      role: projectInvites.role,
      expiresAt: projectInvites.expiresAt,
      acceptedAt: projectInvites.acceptedAt,
      projectName: projects.name,
      projectKey: projects.key,
    })
    .from(projectInvites)
    .innerJoin(projects, eq(projectInvites.projectId, projects.id))
    .where(eq(projectInvites.tokenHash, tokenHash))
    .limit(1);

  if (!row) {
    throw new AppError('Invite link was not found or has been revoked', 404, 'INVITE_NOT_FOUND');
  }

  const status = row.acceptedAt
    ? 'accepted'
    : row.expiresAt.getTime() <= Date.now()
      ? 'expired'
      : 'pending';

  res.status(200).json({
    invite: {
      projectId: row.projectId,
      projectName: row.projectName,
      projectKey: row.projectKey,
      role: row.role,
      requiresEmailMatch: Boolean(row.email),
      status,
      expiresAt: row.expiresAt.toISOString(),
    },
  });
}

export async function acceptInvite(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
  if (!token || token.length < 16) {
    throw new AppError('Invalid invite token', 404, 'INVITE_NOT_FOUND');
  }

  const tokenHash = hashInviteToken(token);
  const db = getDatabase();

  const result = await db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(projectInvites)
      .where(eq(projectInvites.tokenHash, tokenHash))
      .limit(1);

    if (!invite) {
      throw new AppError('Invite link was not found or has been revoked', 404, 'INVITE_NOT_FOUND');
    }
    if (invite.acceptedAt) {
      throw new AppError('This invite link has already been used', 409, 'INVITE_ALREADY_USED');
    }
    if (invite.expiresAt.getTime() <= Date.now()) {
      throw new AppError('This invite link has expired', 410, 'INVITE_EXPIRED');
    }
    if (invite.email && invite.email.toLowerCase() !== req.user!.email.toLowerCase()) {
      throw new AppError(
        'This invitation is restricted to a different email address',
        403,
        'INVITE_EMAIL_MISMATCH'
      );
    }

    const [existingMember] = await tx
      .select()
      .from(projectMembers)
      .where(
        and(eq(projectMembers.projectId, invite.projectId), eq(projectMembers.userId, req.user!.id))
      )
      .limit(1);

    if (existingMember) {
      throw new AppError(
        'You are already a member of this project',
        409,
        'ALREADY_PROJECT_MEMBER'
      );
    }

    await tx.insert(projectMembers).values({
      projectId: invite.projectId,
      userId: req.user!.id,
      role: invite.role,
    });

    await tx
      .update(projectInvites)
      .set({ acceptedAt: new Date() })
      .where(eq(projectInvites.id, invite.id));

    await recordActivity(tx, {
      projectId: invite.projectId,
      actorId: req.user!.id,
      actionType: 'member_joined',
      entityType: 'project',
      entityId: invite.projectId,
      metadataJson: { role: invite.role, username: req.user!.username },
    });

    const [project] = await tx
      .select({ id: projects.id, name: projects.name, key: projects.key })
      .from(projects)
      .where(eq(projects.id, invite.projectId))
      .limit(1);

    if (invite.createdBy !== req.user!.id) {
      await tx.insert(notifications).values({
        userId: invite.createdBy,
        projectId: invite.projectId,
        type: 'member_joined',
        title: `@${req.user!.username} joined ${project?.name ?? 'project'} as ${invite.role}`,
        linkPath: `/projects/${invite.projectId}/team`,
      });
    }

    return {
      projectId: invite.projectId,
      role: invite.role,
      inviterId: invite.createdBy,
    };
  });

  sseHub.subscribeUserToProject(req.user.id, result.projectId);
  sseHub.publishToProject(result.projectId, {
    type: 'member_joined',
    projectId: result.projectId,
    data: { userId: req.user.id, username: req.user.username, role: result.role },
  });
  if (result.inviterId !== req.user.id) {
    sseHub.publishToUsers([result.inviterId], {
      type: 'notification_created',
      projectId: result.projectId,
    });
  }

  res.status(200).json({
    ok: true,
    projectId: result.projectId,
    role: result.role,
  });
}
