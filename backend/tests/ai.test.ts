import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'devflow-ai-test-'));
process.env.NODE_ENV = 'test';
process.env.PGLITE_DATA_DIR = path.join(tempRoot, 'pglite');
process.env.ALLOW_PUBLIC_SIGNUP = 'true';
process.env.AI_DAILY_USER_QUOTA = '2';
process.env.GEMINI_API_KEY = '';

const { createApp } = await import('../src/app.js');
const { initializeDatabase, closeDatabase } = await import('../src/database/index.js');
const { setAiProviderForTesting } = await import('../src/modules/ai/ai.service.js');

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('buildflow_session='));
  return cookiePair;
}

describe('Phase 6 AI Assistant APIs', () => {
  let server: Server;
  let baseUrl = '';
  let ownerCookie = '';
  let viewerCookie = '';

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
        name: 'AI Owner',
        username: 'aiowner',
        email: 'aiowner@example.com',
        password: 'Password123!',
      }),
    });
    ownerCookie = extractSessionCookie(ownerReg);

    const viewerReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'AI Viewer',
        username: 'aiviewer',
        email: 'aiviewer@example.com',
        password: 'Password123!',
      }),
    });
    viewerCookie = extractSessionCookie(viewerReg);
  });

  after(async () => {
    setAiProviderForTesting(null);
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDatabase();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it('returns 503 AI_NOT_CONFIGURED when unconfigured, then streams context-aware responses, enforces Viewer RBAC & daily quotas', async () => {
    // 1. Explicitly simulate unconfigured Gemini provider (independent of local .env) -> 503 AI_NOT_CONFIGURED
    setAiProviderForTesting({
      isConfigured: () => false,
      streamGenerate() {
        return {
          [Symbol.asyncIterator]() {
            return {
              next() {
                return Promise.reject(
                  new Error('streamGenerate should not be called when AI is unconfigured')
                );
              },
            };
          },
        };
      },
    });

    const statusRes = await fetch(`${baseUrl}/api/v1/ai/status`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(statusRes.status, 200);
    const statusBody = (await statusRes.json()) as { configured: boolean; dailyQuotaLimit: number };
    assert.equal(statusBody.configured, false);

    const unconfiguredChat = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ prompt: 'Explain this function', stream: false }),
    });
    assert.equal(unconfiguredChat.status, 503);

    // 2. Inject deterministic test provider (verifying server-side context, SSE, persistence & quota)
    setAiProviderForTesting({
      isConfigured: () => true,
      async *streamGenerate(input) {
        yield `Root cause analysis using `;
        yield `${input.model}: check nginx proxy_buffering.`;
      },
    });

    const projectRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ name: 'AI Core', key: 'AIC' }),
    });
    const projectId = ((await projectRes.json()) as { project: { id: string } }).project.id;

    const { getDatabase } = await import('../src/database/index.js');
    const { projectMembers, users } = await import('../src/database/schema.js');
    const { eq } = await import('drizzle-orm');
    const db = getDatabase();
    const [viewerRow] = await db.select().from(users).where(eq(users.username, 'aiviewer')).limit(1);
    await db.insert(projectMembers).values({ projectId, userId: viewerRow.id, role: 'Viewer' });

    // Viewer cannot prompt project AI context -> 403
    const viewerChat = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: viewerCookie },
      body: JSON.stringify({
        projectId,
        contextType: 'project',
        prompt: 'Break down tasks',
        stream: false,
      }),
    });
    assert.equal(viewerChat.status, 403);

    // SSE stream request 1
    const sseRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        projectId,
        contextType: 'project',
        mode: 'debug',
        prompt: 'Diagnose SSE drop',
        stream: true,
      }),
    });
    assert.equal(sseRes.status, 200);
    const sseText = await sseRes.text();
    assert.ok(sseText.includes('event: meta'));
    assert.ok(sseText.includes('event: delta'));
    assert.ok(sseText.includes('event: done'));

    const listRes = await fetch(`${baseUrl}/api/v1/ai/conversations`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { conversations: Array<{ id: string }> };
    assert.equal(listBody.conversations.length, 1);
    const convId = listBody.conversations[0].id;

    // Rename conversation
    const renameRes = await fetch(`${baseUrl}/api/v1/ai/conversations/${convId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ title: 'Nginx SSE Diagnosis' }),
    });
    assert.equal(renameRes.status, 200);

    // Request 2 hits daily quota limit = 2, so request 3 returns 429
    const req2 = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ conversationId: convId, prompt: 'Follow up', stream: false }),
    });
    assert.equal(req2.status, 200);

    const req3 = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ conversationId: convId, prompt: 'Over quota', stream: false }),
    });
    assert.equal(req3.status, 429);

    // Delete conversation
    const delRes = await fetch(`${baseUrl}/api/v1/ai/conversations/${convId}`, {
      method: 'DELETE',
      headers: { Cookie: ownerCookie },
    });
    assert.equal(delRes.status, 200);
  });
});
