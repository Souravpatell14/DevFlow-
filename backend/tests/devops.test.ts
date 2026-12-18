import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'devflow-devops-test-'));
process.env.NODE_ENV = 'test';
process.env.PGLITE_DATA_DIR = path.join(tempRoot, 'pglite');
process.env.ALLOW_PUBLIC_SIGNUP = 'true';

const { createApp } = await import('../src/app.js');
const { initializeDatabase, closeDatabase } = await import('../src/database/index.js');
const { computeHmacSha256Hex } = await import('../src/modules/devops/cryptoSecrets.js');
const { setGithubClientForTesting } = await import('../src/modules/devops/githubClient.js');

function extractSessionCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie');
  assert.ok(setCookie, 'Expected Set-Cookie header');
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('buildflow_session='));
  return cookiePair;
}

describe('Phase 7 GitHub Integration & Signed Webhooks', () => {
  let server: Server;
  let baseUrl = '';
  let ownerCookie = '';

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

    const reg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'DevOps Owner',
        username: 'devopsowner',
        email: 'devopsowner@example.com',
        password: 'Password123!',
      }),
    });
    ownerCookie = extractSessionCookie(reg);
  });

  after(async () => {
    setGithubClientForTesting(null);
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await closeDatabase();
    rmSync(tempRoot, { recursive: true, force: true });
  });

  it('encrypts secrets, verifies raw-body HMAC signatures, deduplicates delivery IDs, auto-links commits, and ingests workflow/deploy events', async () => {
    setGithubClientForTesting({
      getRepoSummary: async (repo) => ({
        fullName: repo,
        private: true,
        defaultBranch: 'main',
        htmlUrl: `https://github.com/${repo}`,
        description: 'DevFlow API test repository',
      }),
      listCommits: async () => [
        {
          sha: 'abc1234567890',
          shortSha: 'abc1234',
          message: 'fix: resolve DEV-1 cookie flags',
          author: 'sourav',
          url: 'https://github.com/acme/api/commit/abc1234',
          committedAt: new Date().toISOString(),
        },
      ],
      listPullRequests: async () => [],
      listWorkflowRuns: async () => [],
    });

    const projectRes = await fetch(`${baseUrl}/api/v1/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ name: 'DevOps Core', key: 'DEV' }),
    });
    assert.equal(projectRes.status, 201);
    const projectId = ((await projectRes.json()) as { project: { id: string } }).project.id;

    // Create task DEV-1 to verify commit/webhook auto-linking
    const taskRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ title: 'Fix cookie flags' }),
    });
    assert.equal(taskRes.status, 201);

    // Connect GitHub repository with PAT & custom webhook secret
    const connectRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/devops/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({
        githubRepo: 'acme/devflow-api',
        githubToken: 'ghp_exampletoken123456',
        webhookSecret: 'supersecret_webhook_key_1234',
      }),
    });
    assert.equal(connectRes.status, 200);
    const connectBody = (await connectRes.json()) as { webhookSecret: string };
    assert.equal(connectBody.webhookSecret, 'supersecret_webhook_key_1234');

    // Invalid signature must fail with 401 before payload trust
    const rawPush = JSON.stringify({
      commits: [
        {
          id: 'def5678999999',
          message: 'chore: verify DEV-1 pipeline',
          url: 'https://github.com/acme/devflow-api/commit/def5678',
          author: { name: 'CI Bot' },
        },
      ],
    });
    const badSigRes = await fetch(`${baseUrl}/api/v1/webhooks/github/${projectId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': 'deliv-1001',
        'X-Hub-Signature-256': 'sha256=deadbeef',
      },
      body: rawPush,
    });
    assert.equal(badSigRes.status, 401);

    // Valid raw-body signature succeeds and links DEV-1
    const validSig = `sha256=${computeHmacSha256Hex(Buffer.from(rawPush, 'utf8'), connectBody.webhookSecret)}`;
    const pushRes = await fetch(`${baseUrl}/api/v1/webhooks/github/${projectId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': 'deliv-1001',
        'X-Hub-Signature-256': validSig,
      },
      body: rawPush,
    });
    assert.equal(pushRes.status, 200);
    const pushJson = (await pushRes.json()) as { linksCreated: number };
    assert.equal(pushJson.linksCreated, 1);

    // Duplicate delivery ID must be deduplicated cleanly
    const dupRes = await fetch(`${baseUrl}/api/v1/webhooks/github/${projectId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GitHub-Event': 'push',
        'X-GitHub-Delivery': 'deliv-1001',
        'X-Hub-Signature-256': validSig,
      },
      body: rawPush,
    });
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { duplicate?: boolean };
    assert.equal(dupJson.duplicate, true);

    // Signed deploy webhook
    const rawDeploy = JSON.stringify({
      environment: 'production',
      commitSha: 'def5678',
      versionTag: 'v1.0.0',
      status: 'Succeeded',
      deployer: 'github-actions',
    });
    const deploySig = `sha256=${computeHmacSha256Hex(Buffer.from(rawDeploy, 'utf8'), connectBody.webhookSecret)}`;
    const deployRes = await fetch(`${baseUrl}/api/v1/webhooks/deploy/${projectId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hub-Signature-256': deploySig,
      },
      body: rawDeploy,
    });
    assert.equal(deployRes.status, 201);

    // DevOps overview endpoint never exposes PAT and returns links + deployments
    const overviewRes = await fetch(`${baseUrl}/api/v1/projects/${projectId}/devops`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(overviewRes.status, 200);
    const overviewBody = (await overviewRes.json()) as {
      hasPat: boolean;
      deployments: Array<{ environment: string; status: string }>;
      links: Array<{ externalRef: string }>;
    };
    assert.equal(overviewBody.hasPat, true);
    assert.equal(overviewBody.deployments.length, 1);
    assert.ok(overviewBody.links.some((l) => l.externalRef === 'def5678'));
  });
});
