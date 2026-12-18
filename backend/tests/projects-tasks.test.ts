import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeDatabase, getDatabase, initializeDatabase } from '../src/database/index.js';
import { notifications, projectMembers } from '../src/database/schema.js';
import { eq } from 'drizzle-orm';

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Unexpected address');
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function getCookie(res: Response): string {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, 'Expected Set-Cookie');
  return raw.split(';')[0]!;
}

async function registerUser(
  baseUrl: string,
  name: string,
  username: string,
  email: string
): Promise<{ id: string; cookie: string }> {
  const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
    body: JSON.stringify({ name, username, email, password: 'Password123!' }),
  });
  assert.equal(res.status, 201);
  const cookie = getCookie(res);
  const body = (await res.json()) as { user: { id: string } };
  return { id: body.user.id, cookie };
}

describe('Phase 3 Core Project Management APIs', () => {
  let tempDir: string;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devflow-phase3-'));
    await initializeDatabase(tempDir);
    const started = await startServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('handles Projects CRUD, Milestones progress, atomic Task keys, Subtasks, Comments/@mentions, RBAC, and Dashboard aggregation', async () => {
    const owner = await registerUser(baseUrl, 'Owner User', 'owner_u', 'owner@test.dev');
    const member = await registerUser(baseUrl, 'Member User', 'member_u', 'member@test.dev');
    const viewer = await registerUser(baseUrl, 'Viewer User', 'viewer_u', 'viewer@test.dev');

    // 1. Create Project + Duplicate Key Check
    const projRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({
        name: 'DevFlow Core',
        key: 'DF',
        description: 'Core SaaS platform',
        techStack: ['React', 'Express', 'PGlite'],
      }),
    });
    assert.equal(projRes.status, 201);
    const projBody = (await projRes.json()) as { project: { id: string; key: string } };
    const projectId = projBody.project.id;

    const dupProjRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: owner.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ name: 'Dup', key: 'DF' }),
    });
    assert.equal(dupProjRes.status, 409);

    // Add member & viewer into project_members for RBAC testing
    const db = getDatabase();
    await db.insert(projectMembers).values([
      { projectId, userId: member.id, role: 'Member' },
      { projectId, userId: viewer.id, role: 'Viewer' },
    ]);

    // 2. Create Milestone
    const msRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/milestones`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: member.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({
        title: 'Beta Release',
        dueDate: '2026-12-28T00:00:00.000Z',
      }),
    });
    assert.equal(msRes.status, 201);
    const milestoneId = ((await msRes.json()) as { milestone: { id: string } }).milestone.id;

    // 3. Atomic Concurrent Task Creation (DF-1, DF-2, DF-3)
    const taskCreates = await Promise.all([
      fetch(`${baseUrl}/api/v1/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: owner.cookie,
          Origin: env.APP_ORIGIN,
        },
        body: JSON.stringify({
          title: 'Set up Kanban board',
          status: 'Done',
          priority: 'High',
          assigneeId: member.id,
          milestoneId,
          labels: ['frontend'],
        }),
      }),
      fetch(`${baseUrl}/api/v1/projects/${projectId}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: member.cookie,
          Origin: env.APP_ORIGIN,
        },
        body: JSON.stringify({
          title: 'Wire real dashboard metrics',
          status: 'In Progress',
          priority: 'Urgent',
          assigneeId: owner.id,
          milestoneId,
          dueDate: '2026-12-20T00:00:00.000Z',
          labels: ['api'],
        }),
      }),
    ]);

    assert.equal(taskCreates[0].status, 201);
    assert.equal(taskCreates[1].status, 201);

    const t1 = ((await taskCreates[0].json()) as { task: { id: string; issueKey: string } }).task;
    const t2 = ((await taskCreates[1].json()) as { task: { id: string; issueKey: string } }).task;
    assert.notEqual(t1.issueKey, t2.issueKey);
    assert.deepEqual([t1.issueKey, t2.issueKey].sort(), ['DF-1', 'DF-2']);

    // Viewer cannot create tasks
    const viewerCreate = await fetch(`${baseUrl}/api/v1/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: viewer.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ title: 'Should fail' }),
    });
    assert.equal(viewerCreate.status, 403);

    // Member cannot delete owner's task (t1)
    const memberDelOwnerTask = await fetch(`${baseUrl}/api/v1/tasks/${t1.id}`, {
      method: 'DELETE',
      headers: { Cookie: member.cookie, Origin: env.APP_ORIGIN },
    });
    assert.equal(memberDelOwnerTask.status, 403);

    // 4. Subtasks & Comments with @mention notification
    const subRes = await fetch(`${baseUrl}/api/v1/tasks/${t2.id}/subtasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: member.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ titles: ['Query tasks table', 'Render KPIs'] }),
    });
    assert.equal(subRes.status, 201);
    const createdSubs = ((await subRes.json()) as { subtasks: Array<{ id: string }> }).subtasks;
    assert.equal(createdSubs.length, 2);

    const toggleSub = await fetch(`${baseUrl}/api/v1/subtasks/${createdSubs[0]!.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: member.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ isCompleted: true }),
    });
    assert.equal(toggleSub.status, 200);

    const commentRes = await fetch(`${baseUrl}/api/v1/tasks/${t2.id}/comments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: viewer.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ body: 'Looks great @member_u, please check edge cases.' }),
    });
    assert.equal(commentRes.status, 201);

    const memberNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, member.id));
    assert.ok(memberNotifs.some((n) => n.type === 'mention'));

    // 5. Milestone progress reflects 1/2 Done = 50%
    const overviewRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
      headers: { Cookie: owner.cookie },
    });
    assert.equal(overviewRes.status, 200);
    const overviewBody = (await overviewRes.json()) as {
      metrics: { completionPercent: number; totalTasks: number };
      milestones: Array<{ progressPercent: number }>;
    };
    assert.equal(overviewBody.metrics.totalTasks, 2);
    assert.equal(overviewBody.metrics.completionPercent, 50);
    assert.equal(overviewBody.milestones[0]?.progressPercent, 50);

    // 6. Live Dashboard reflects real PGlite data
    const dashRes = await fetch(`${baseUrl}/api/v1/dashboard`, {
      headers: { Cookie: owner.cookie },
    });
    assert.equal(dashRes.status, 200);
    const dashBody = (await dashRes.json()) as {
      summary: { totalProjects: number; totalTasks: number; completedTasks: number };
      myTasks: Array<{ issueKey: string }>;
    };
    assert.equal(dashBody.summary.totalProjects, 1);
    assert.equal(dashBody.summary.totalTasks, 2);
    assert.equal(dashBody.summary.completedTasks, 1);
    assert.equal(dashBody.myTasks.length, 1);

    // 7. Task filter search
    const filterRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/tasks?priority=Urgent`, {
      headers: { Cookie: viewer.cookie },
    });
    assert.equal(filterRes.status, 200);
    const filterBody = (await filterRes.json()) as { tasks: Array<{ id: string }> };
    assert.equal(filterBody.tasks.length, 1);
    assert.equal(filterBody.tasks[0]?.id, t2.id);

    // 8. Member cannot update project settings; Owner can archive & delete
    const memberPatchProj = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: member.cookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({ status: 'Archived' }),
    });
    assert.equal(memberPatchProj.status, 403);

    const ownerDeleteProj = await fetch(`${baseUrl}/api/v1/projects/${projectId}`, {
      method: 'DELETE',
      headers: { Cookie: owner.cookie, Origin: env.APP_ORIGIN },
    });
    assert.equal(ownerDeleteProj.status, 200);
  });
});
