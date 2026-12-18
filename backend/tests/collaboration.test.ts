import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'devflow-collab-test-'));
process.env.NODE_ENV = 'test';
process.env.PGLITE_DATA_DIR = path.join(tempRoot, 'pglite');
process.env.ALLOW_PUBLIC_SIGNUP = 'true';

const { createApp } = await import('../src/app.js');
const { initializeDatabase, closeDatabase } = await import('../src/database/index.js');
const { sseHub } = await import('../src/modules/events/sseHub.js');

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('buildflow_session='));
  return cookiePair;
}

describe('Phase 5 Collaboration, Invites, Notifications & SSE', () => {
  let server: Server;
  let baseUrl = '';
  let ownerCookie = '';
  let joinerCookie = '';

  before(async () => {
    await initializeDatabase();
    const app = createApp();
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => {
      server.once('listening', () => resolve());
    });
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to bind test server');
    }
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const reg1 = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Collab Owner',
        username: 'collabowner',
        email: 'collabowner@example.com',
        password: 'Password123!',
      }),
    });
    ownerCookie = extractSessionCookie(reg1);

    const reg2 = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Collab Joiner',
        username: 'collabjoiner',
        email: 'collabjoiner@example.com',
        password: 'Password123!',
      }),
    });
    joinerCookie = extractSessionCookie(reg2);
  });

  after(async () => {
    sseHub.closeAll();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDatabase();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it('creates single-use invites, enforces email & single-use rules, updates notifications, and streams SSE', async () => {
    const projectRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ name: 'Team Sync App', key: 'SYNC' }),
    });
    assert.equal(projectRes.status, 201);
    const projectId = ((await projectRes.json()) as { project: { id: string } }).project.id;

    // Connect SSE as owner and verify initial connected event arrives
    const sseAbort = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/v1/events/stream`, {
      headers: { Cookie: ownerCookie },
      signal: sseAbort.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.ok(sseRes.headers.get('content-type')?.includes('text/event-stream'));

    const reader = sseRes.body!.getReader();
    const firstChunk = await reader.read();
    const firstText = new TextDecoder().decode(firstChunk.value);
    assert.ok(firstText.includes('event: connected'));
    sseAbort.abort();

    // Create email-restricted invite for collabjoiner
    const inviteRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        email: 'collabjoiner@example.com',
        role: 'Member',
        expiresInDays: 7,
      }),
    });
    assert.equal(inviteRes.status, 201);
    const inviteData = (await inviteRes.json()) as { invitePath: string };
    const token = inviteData.invitePath.replace('/invite/', '');

    // Preview invite
    const previewRes = await fetch(`${baseUrl}/api/v1/invites/${token}`);
    assert.equal(previewRes.status, 200);
    const previewBody = (await previewRes.json()) as {
      invite: { projectKey: string; role: string; status: string };
    };
    assert.equal(previewBody.invite.projectKey, 'SYNC');
    assert.equal(previewBody.invite.status, 'pending');

    // Joiner accepts invite
    const acceptRes = await fetch(`${baseUrl}/api/v1/invites/${token}/accept`, {
      method: 'POST',
      headers: { Cookie: joinerCookie },
    });
    assert.equal(acceptRes.status, 200);

    // Second use fails with 409 single-use enforcement
    const reuseRes = await fetch(`${baseUrl}/api/v1/invites/${token}/accept`, {
      method: 'POST',
      headers: { Cookie: joinerCookie },
    });
    assert.equal(reuseRes.status, 409);

    // Owner should now have unread notification about member_joined
    const notifRes = await fetch(`${baseUrl}/api/v1/notifications`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(notifRes.status, 200);
    const notifBody = (await notifRes.json()) as {
      unreadCount: number;
      notifications: Array<{ id: string; type: string; isRead: boolean }>;
    };
    assert.ok(notifBody.unreadCount >= 1);
    const joinNotif = notifBody.notifications.find((n) => n.type === 'member_joined');
    assert.ok(joinNotif);

    // Mark notification read
    const readRes = await fetch(`${baseUrl}/api/v1/notifications/${joinNotif.id}/read`, {
      method: 'PATCH',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(readRes.status, 200);

    const afterReadRes = await fetch(`${baseUrl}/api/v1/notifications?unreadOnly=true`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(afterReadRes.status, 200);
    const afterReadBody = (await afterReadRes.json()) as { unreadCount: number };
    assert.equal(afterReadBody.unreadCount, 0);
  });
});
