import { and, desc, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDatabase } from '../../database/index.js';
import { notifications } from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';

const uuidSchema = z.string().uuid('Invalid notification ID');

export async function listNotifications(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const unreadOnly = req.query.unreadOnly === 'true';

  const db = getDatabase();
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, req.user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(60);

  const unreadCount = rows.filter((r) => !r.isRead).length;
  const filtered = unreadOnly ? rows.filter((r) => !r.isRead) : rows;

  res.status(200).json({
    unreadCount,
    notifications: filtered.map((n) => ({
      id: n.id,
      projectId: n.projectId,
      type: n.type,
      title: n.title,
      linkPath: n.linkPath,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
  });
}

export async function markNotificationRead(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  const notificationId = uuidSchema.parse(req.params.notificationId);

  const db = getDatabase();
  const [updated] = await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, req.user.id)))
    .returning();

  if (!updated) {
    throw new AppError('Notification not found', 404, 'NOT_FOUND');
  }

  res.status(200).json({ ok: true, id: updated.id });
}

export async function markAllNotificationsRead(req: Request, res: Response): Promise<void> {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');

  const db = getDatabase();
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.userId, req.user.id), eq(notifications.isRead, false)));

  res.status(200).json({ ok: true });
}
