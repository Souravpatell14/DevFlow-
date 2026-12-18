import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'devflow-bugs-test-'));
process.env.NODE_ENV = 'test';
process.env.PGLITE_DATA_DIR = path.join(tempRoot, 'pglite');
process.env.ALLOW_PUBLIC_SIGNUP = 'true';

const { createApp } = await import('../src/app.js');
const { initializeDatabase, closeDatabase } = await import('../src/database/index.js');

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('buildflow_session='));
  return cookiePair;
}

describe('Phase 4 Bug Tracker APIs', () => {
  let server: Server;
  let baseUrl = '';
  let ownerCookie = '';
  let memberCookie = '';
  let viewerCookie = '';
  let memberId = '';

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

    const ownerReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bug Owner',
        username: 'bugowner',
        email: 'bugowner@example.com',
        password: 'Password123!',
      }),
    });
    ownerCookie = extractSessionCookie(ownerReg);

    const memberReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bug Member',
        username: 'bugmember',
        email: 'bugmember@example.com',
        password: 'Password123!',
      }),
    });
    memberCookie = extractSessionCookie(memberReg);
    memberId = ((await memberReg.json()) as { user: { id: string } }).user.id;

    const viewerReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bug Viewer',
        username: 'bugviewer',
        email: 'bugviewer@example.com',
        password: 'Password123!',
      }),
    });
    viewerCookie = extractSessionCookie(viewerReg);
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDatabase();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it('supports Bugs CRUD, severity/status lifecycle, stack trace storage, comments/@mentions, and RBAC', async () => {
    const projectRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ name: 'Bug Test App', key: 'BUG' }),
    });
    assert.equal(projectRes.status, 201);
    const projectId = ((await projectRes.json()) as { project: { id: string } }).project.id;

    const { getDatabase } = await import('../src/database/index.js');
    const { projectMembers, notifications, users } = await import('../src/database/schema.js');
    const { eq } = await import('drizzle-orm');
    const db = getDatabase();
    const [viewerRow] = await db.select().from(users).where(eq(users.username, 'bugviewer')).limit(1);
    await db.insert(projectMembers).values([
      { projectId, userId: memberId, role: 'Member' },
      { projectId, userId: viewerRow.id, role: 'Viewer' },
    ]);

    // Owner creates critical bug assigned to member
    const createBugRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/bugs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        title: 'SSE disconnects under nginx proxy timeout',
        severity: 'Critical',
        status: 'Open',
        stepsToReproduce: '1. Open stream\n2. Wait 60s',
        expectedBehavior: 'Heartbeat keeps connection alive',
        actualBehavior: 'Connection drops with 504',
        environment: 'Node 22 + Ubuntu 24.04',
        stackTrace: 'Error: ECONNRESET\n    at Socket.socketErrorListener (node:_http_client:500:9)',
        assigneeId: memberId,
      }),
    });
    assert.equal(createBugRes.status, 201);
    const created = (await createBugRes.json()) as {
      bug: { id: string; issueKey: string; severity: string; status: string };
    };
    assert.equal(created.bug.issueKey, 'BUG-1');
    assert.equal(created.bug.severity, 'Critical');

    // Viewer cannot create bug
    const viewerCreateRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/bugs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({ title: 'Should fail for viewer' }),
    });
    assert.equal(viewerCreateRes.status, 403);

    // Member updates status and adds resolution notes
    const patchRes = await fetch(`${baseUrl}/api/v1/bugs/${created.bug.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: memberCookie },
      body: JSON.stringify({
        status: 'Resolved',
        resolutionNotes: 'Added 25s SSE heartbeat comments and proxy_buffering off.',
      }),
    });
    assert.equal(patchRes.status, 200);

    // Member deletes someone else's bug -> 403
    const memberDeleteRes = await fetch(`${baseUrl}/api/v1/bugs/${created.bug.id}`, {
      method: 'DELETE',
      headers: { Cookie: memberCookie },
    });
    assert.equal(memberDeleteRes.status, 403);

    // Comment with @mention triggers notification
    const commentRes = await fetch(`${baseUrl}/api/v1/bugs/${created.bug.id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({ body: 'Confirmed @bugmember fix looks good on staging.' }),
    });
    assert.equal(commentRes.status, 201);

    const memberNotifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, memberId));
    assert.ok(memberNotifs.some((n) => n.type === 'bug_assigned'));
    assert.ok(memberNotifs.some((n) => n.type === 'mention'));

    // Filter bugs list
    const listRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/bugs?severity=Critical`, {
      headers: { Cookie: viewerCookie },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      summary: { total: number; resolvedOrClosed: number };
      bugs: Array<{ issueKey: string }>;
    };
    assert.equal(listBody.bugs.length, 1);
    assert.equal(listBody.bugs[0].issueKey, 'BUG-1');
    assert.equal(listBody.summary.resolvedOrClosed, 1);

    // Get detail checks stackTrace & resolutionNotes
    const detailRes = await fetch(`${baseUrl}/api/v1/bugs/${created.bug.id}`, {
      headers: { Cookie: viewerCookie },
    });
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      bug: { stackTrace: string; resolutionNotes: string };
      comments: Array<{ body: string }>;
    };
    assert.ok(detailBody.bug.stackTrace.includes('ECONNRESET'));
    assert.ok(detailBody.bug.resolutionNotes.includes('SSE heartbeat'));
    assert.equal(detailBody.comments.length, 1);
  });
});
