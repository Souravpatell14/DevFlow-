import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { sql } from 'drizzle-orm';
import { createApp } from '../src/app.js';
import { closeDatabase, initializeDatabase } from '../src/database/index.js';

async function startTestServer(): Promise<{ server: Server; baseUrl: string }> {
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Unexpected test server address');
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

describe('Phase 1 Foundation API & PGlite Persistence', () => {
  let tempDataDir: string;
  let server: Server;
  let baseUrl: string;

  before(async () => {
    tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devflow-phase1-'));
    await initializeDatabase(tempDataDir);
    const started = await startTestServer();
    server = started.server;
    baseUrl = started.baseUrl;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeDatabase();
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  });

  it('GET /api/v1/health returns 200 and connected PGlite status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: string; database: string; service: string };
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'connected');
    assert.equal(body.service, 'buildflow-api');
  });

  it('GET /api/v1/dashboard requires authentication', async () => {
    const res = await fetch(`${baseUrl}/api/v1/dashboard`);
    assert.equal(res.status, 401);
  });

  it('returns 404 JSON payload for unknown routes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { error: { code: string } };
    assert.equal(body.error.code, 'NOT_FOUND');
  });

  it('persists PGlite data across close and reopen on the same directory', async () => {
    const persistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'devflow-persist-'));
    try {
      await closeDatabase();
      const db1 = await initializeDatabase(persistDir);
      await db1.execute(
        sql`CREATE TABLE IF NOT EXISTS _phase1_probe (id INT PRIMARY KEY, label TEXT)`
      );
      await db1.execute(sql`INSERT INTO _phase1_probe (id, label) VALUES (1, 'persisted')`);
      await closeDatabase();

      const db2 = await initializeDatabase(persistDir);
      const res = await db2.execute(sql`SELECT label FROM _phase1_probe WHERE id = 1`);
      const rows = res.rows as Array<{ label: string }>;
      assert.equal(rows[0]?.label, 'persisted');
    } finally {
      await closeDatabase();
      await initializeDatabase(tempDataDir);
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });
});
