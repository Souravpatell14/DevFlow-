import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { getDatabase } from '../../database/index.js';
import { projectMembers } from '../../database/schema.js';
import { AppError } from '../../middleware/errorHandler.js';
import { sseHub } from './sseHub.js';

export async function streamEvents(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }

  const db = getDatabase();
  const memberships = await db
    .select({ projectId: projectMembers.projectId })
    .from(projectMembers)
    .where(eq(projectMembers.userId, req.user.id));

  const projectIds = memberships.map((m) => m.projectId);
  const clientId = randomUUID();

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  sseHub.register(clientId, req.user.id, projectIds, res);
  sseHub.sendToClient(res, {
    type: 'connected',
    data: { userId: req.user.id, projectCount: projectIds.length },
  });

  req.on('close', () => {
    sseHub.unregister(clientId);
  });
}
