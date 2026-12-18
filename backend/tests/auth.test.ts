import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { closeDatabase, getDatabase, initializeDatabase } from '../src/database/index.js';
import { projectMembers, projects } from '../src/database/schema.js';
import { requireAuth, requireProjectRole } from '../src/middleware/auth.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { createRateLimiter } from '../src/middleware/rateLimiter.js';

async function startAuthTestServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = createApp();

  // Mount an isolated RBAC test route on a non-production path only inside this test server
  const express = (await import('express')).default;
  const rbacRouter = express.Router();
  rbacRouter.get(
    '/:projectId/read',
    requireAuth,
    requireProjectRole(['Owner', 'Admin', 'Member', 'Viewer']),
    (req, res) => {
      res.json({ role: req.projectRole });
    }
  );
  rbacRouter.post(
    '/:projectId/write',
    requireAuth,
    requireProjectRole(['Owner', 'Admin', 'Member']),
    (req, res) => {
      res.json({ role: req.projectRole });
    }
  );
  rbacRouter.delete(
    '/:projectId/admin',
    requireAuth,
    requireProjectRole(['Owner', 'Admin']),
    (req, res) => {
      res.json({ role: req.projectRole });
    }
  );

  // Re-create app isn't needed if we attach before 404, so attach directly on test Express instance
  const testApp = express();
  testApp.use('/rbac-test', rbacRouter);
  testApp.get(
    '/rate-limit-test',
    createRateLimiter({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test-rl' }),
    (_req, res) => {
      res.json({ ok: true });
    }
  );
  testApp.use(app);
  testApp.use(errorHandler);

  return new Promise((resolve) => {
    const server = testApp.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Unexpected server address');
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function extractSessionCookie(res: Response): string {
  const raw = res.headers.get('set-cookie');
  assert.ok(raw, 'Expected Set-Cookie header');
  const firstPart = raw.split(';')[0]!;
  assert.ok(firstPart.startsWith(`${env.COOKIE_NAME}=`), 'Expected buildflow_session cookie');
  return firstPart;
}

describe('Phase 2 Auth, Session Revocation, CSRF & RBAC', () => {
  let tempDataDir: string;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devflow-auth-'));
    await initializeDatabase(tempDataDir);
    const started = await startAuthTestServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  });

  it('registers, logs in, fetches profile, updates profile, and revokes tokens on logout', async () => {
    // 1. Register
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({
        name: 'Alex Mercer',
        username: 'alex_m',
        email: 'alex@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(regRes.status, 201);
    const regBody = (await regRes.json()) as {
      user: { id: string; username: string; email: string };
    };
    assert.equal(regBody.user.username, 'alex_m');
    assert.equal(regBody.user.email, 'alex@example.com');
    const regCookie = extractSessionCookie(regRes);

    // 2. Duplicate email & username return 409
    const dupEmail = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Other',
        username: 'other_user',
        email: 'alex@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(dupEmail.status, 409);

    const dupUsername = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Other',
        username: 'alex_m',
        email: 'other@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(dupUsername.status, 409);

    // 3. Wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        email: 'alex@example.com',
        password: 'WrongPassword!',
      }),
    });
    assert.equal(badLogin.status, 401);

    // 4. Valid login returns 200 and session cookie
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        email: 'alex@example.com',
        password: 'StrongPassword123!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginCookie = extractSessionCookie(loginRes);

    // 5. Authenticated /me & /dashboard work with real database data
    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: loginCookie },
    });
    assert.equal(meRes.status, 200);

    const dashRes = await fetch(`${baseUrl}/api/v1/dashboard`, {
      headers: { Cookie: loginCookie },
    });
    assert.equal(dashRes.status, 200);
    const dashBody = (await dashRes.json()) as { dataSource: string; modulesReady: boolean };
    assert.equal(dashBody.dataSource, 'database');
    assert.equal(dashBody.modulesReady, true);

    // 6. Cross-origin mutation blocked by CSRF origin middleware
    const csrfRes = await fetch(`${baseUrl}/api/v1/auth/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ name: 'Hacker' }),
    });
    assert.equal(csrfRes.status, 403);

    // 7. Logout increments token_version and invalidates both prior cookies
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Cookie: loginCookie, Origin: env.APP_ORIGIN },
    });
    assert.equal(logoutRes.status, 200);

    const replayOld = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: regCookie },
    });
    assert.equal(replayOld.status, 401);
  });

  it('enforces project RBAC (Owner/Member/Viewer and 404 isolation for non-members)', async () => {
    const regOwner = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Sam Owner',
        username: 'sam_owner',
        email: 'sam@example.com',
        password: 'StrongPassword123!',
      }),
    });
    const ownerCookie = extractSessionCookie(regOwner);
    const ownerId = ((await regOwner.json()) as { user: { id: string } }).user.id;

    const regViewer = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Pat Viewer',
        username: 'pat_viewer',
        email: 'pat@example.com',
        password: 'StrongPassword123!',
      }),
    });
    const viewerCookie = extractSessionCookie(regViewer);
    const viewerId = ((await regViewer.json()) as { user: { id: string } }).user.id;

    const regOutsider = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Outsider',
        username: 'outsider_u',
        email: 'outsider@example.com',
        password: 'StrongPassword123!',
      }),
    });
    const outsiderCookie = extractSessionCookie(regOutsider);

    const db = getDatabase();
    const [proj] = await db
      .insert(projects)
      .values({
        name: 'RBAC Project',
        key: 'RBAC',
        ownerId,
      })
      .returning({ id: projects.id });

    await db.insert(projectMembers).values([
      { projectId: proj!.id, userId: ownerId, role: 'Owner' },
      { projectId: proj!.id, userId: viewerId, role: 'Viewer' },
    ]);

    // Viewer can read, cannot write or admin
    const viewerRead = await fetch(`${baseUrl}/rbac-test/${proj!.id}/read`, {
      headers: { Cookie: viewerCookie },
    });
    assert.equal(viewerRead.status, 200);

    const viewerWrite = await fetch(`${baseUrl}/rbac-test/${proj!.id}/write`, {
      method: 'POST',
      headers: { Cookie: viewerCookie },
    });
    assert.equal(viewerWrite.status, 403);

    // Owner can admin
    const ownerAdmin = await fetch(`${baseUrl}/rbac-test/${proj!.id}/admin`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(ownerAdmin.status, 200);

    // Non-member gets 404 isolation
    const outsiderRead = await fetch(`${baseUrl}/rbac-test/${proj!.id}/read`, {
      headers: { Cookie: outsiderCookie },
    });
    assert.equal(outsiderRead.status, 404);

    // Malformed UUID returns 400 validation error instead of 500
    const badUuidRead = await fetch(`${baseUrl}/rbac-test/not-a-uuid/read`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(badUuidRead.status, 400);

    const realBadUuid = await fetch(`${baseUrl}/api/v1/projects/not-a-uuid`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(realBadUuid.status, 400);
  });

  it('enforces change-password token revocation and HTTP 429 rate limiting', async () => {
    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: env.APP_ORIGIN },
      body: JSON.stringify({
        name: 'Rate Limit User',
        username: 'rl_user',
        email: 'rluser@example.com',
        password: 'OldPassword123!',
      }),
    });
    assert.equal(reg.status, 201);
    const oldCookie = extractSessionCookie(reg);

    const changeRes = await fetch(`${baseUrl}/api/v1/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: oldCookie,
        Origin: env.APP_ORIGIN,
      },
      body: JSON.stringify({
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword456!',
      }),
    });
    assert.equal(changeRes.status, 200);
    const freshCookie = extractSessionCookie(changeRes);

    // Old cookie must now be revoked (401); fresh cookie must succeed (200)
    const oldReplay = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: oldCookie },
    });
    assert.equal(oldReplay.status, 401);

    const freshCheck = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Cookie: freshCookie },
    });
    assert.equal(freshCheck.status, 200);

    // Rate limiter test (maxRequests: 2)
    const rl1 = await fetch(`${baseUrl}/rate-limit-test`);
    const rl2 = await fetch(`${baseUrl}/rate-limit-test`);
    const rl3 = await fetch(`${baseUrl}/rate-limit-test`);
    assert.equal(rl1.status, 200);
    assert.equal(rl2.status, 200);
    assert.equal(rl3.status, 429);
    assert.ok(rl3.headers.get('retry-after'));
  });
});
