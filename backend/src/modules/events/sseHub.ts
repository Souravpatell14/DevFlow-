import type { Response } from 'express';

export interface SseEventPayload {
  type:
    | 'connected'
    | 'notification_created'
    | 'task_changed'
    | 'bug_changed'
    | 'comment_added'
    | 'member_joined';
  projectId?: string;
  data?: Record<string, unknown>;
}

interface SseClient {
  id: string;
  userId: string;
  projectIds: Set<string>;
  res: Response;
  heartbeatTimer: ReturnType<typeof setInterval>;
}

class SseHub {
  private clients = new Map<string, SseClient>();

  register(clientId: string, userId: string, projectIds: string[], res: Response): void {
    const heartbeatTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n');
      }
    }, 25_000);

    this.clients.set(clientId, {
      id: clientId,
      userId,
      projectIds: new Set(projectIds),
      res,
      heartbeatTimer,
    });
  }

  unregister(clientId: string): void {
    const existing = this.clients.get(clientId);
    if (!existing) return;
    clearInterval(existing.heartbeatTimer);
    this.clients.delete(clientId);
  }

  subscribeUserToProject(userId: string, projectId: string): void {
    for (const client of this.clients.values()) {
      if (client.userId === userId) {
        client.projectIds.add(projectId);
      }
    }
  }

  sendToClient(res: Response, payload: SseEventPayload): void {
    if (res.writableEnded) return;
    res.write(`event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  publishToUsers(userIds: string[], payload: SseEventPayload): void {
    const targetSet = new Set(userIds);
    for (const client of this.clients.values()) {
      if (targetSet.has(client.userId)) {
        this.sendToClient(client.res, payload);
      }
    }
  }

  publishToProject(projectId: string, payload: SseEventPayload): void {
    for (const client of this.clients.values()) {
      if (client.projectIds.has(projectId)) {
        this.sendToClient(client.res, payload);
      }
    }
  }

  closeAll(): void {
    for (const client of this.clients.values()) {
      clearInterval(client.heartbeatTimer);
      if (!client.res.writableEnded) {
        client.res.end();
      }
    }
    this.clients.clear();
  }
}

export const sseHub = new SseHub();
