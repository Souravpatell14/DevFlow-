import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import { env } from '../config/env.js';
import { runMigrations } from './migrate.js';
import { schema } from './schema.js';

export type AppDatabase = PgliteDatabase<typeof schema>;

let pgliteClient: PGlite | null = null;
let drizzleDb: AppDatabase | null = null;
let activeLockServer: net.Server | null = null;
let activeSocketPath: string | null = null;

function getProcessMutexEndpoint(normalizedDir: string): string {
  const hash = crypto.createHash('sha256').update(normalizedDir).digest('hex').slice(0, 16);
  if (process.platform === 'win32') {
    return `\\\\.\\pipe\\buildflow-pglite-${hash}`;
  }
  return path.join(os.tmpdir(), `buildflow-pglite-${hash}.sock`);
}

function probeSocketAlive(endpoint: string): Promise<boolean> {
  return new Promise((resolve) => {
    const client = net.connect(endpoint);
    const done = (alive: boolean) => {
      client.removeAllListeners();
      client.destroy();
      resolve(alive);
    };
    client.once('connect', () => done(true));
    client.once('error', () => done(false));
  });
}

function listenOnMutexEndpoint(endpoint: string): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', (err) => {
      server.close();
      reject(err);
    });
    server.listen(endpoint, () => {
      server.unref();
      resolve(server);
    });
  });
}

async function acquireKernelProcessLock(normalizedDir: string): Promise<void> {
  const endpoint = getProcessMutexEndpoint(normalizedDir);

  try {
    activeLockServer = await listenOnMutexEndpoint(endpoint);
    activeSocketPath = process.platform === 'win32' ? null : endpoint;
    return;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EADDRINUSE') {
      throw error;
    }

    // On POSIX, an orphaned .sock file may remain after SIGKILL; probe whether it is live
    if (process.platform !== 'win32') {
      const alive = await probeSocketAlive(endpoint);
      if (!alive) {
        fs.rmSync(endpoint, { force: true });
        activeLockServer = await listenOnMutexEndpoint(endpoint);
        activeSocketPath = endpoint;
        return;
      }
    }

    throw new Error(
      `PGlite directory "${normalizedDir}" is already locked by another active DevFlow process. Stop that process before starting another backend instance.`,
      { cause: error }
    );
  }
}

function releaseKernelProcessLock(): void {
  if (activeLockServer) {
    try {
      activeLockServer.close();
    } catch {
      // Ignore close errors during shutdown
    } finally {
      activeLockServer = null;
    }
  }
  if (activeSocketPath) {
    try {
      fs.rmSync(activeSocketPath, { force: true });
    } catch {
      // Ignore cleanup errors during shutdown
    } finally {
      activeSocketPath = null;
    }
  }
}

function ensureWritableDirectoryTree(dirPath: string): void {
  if (process.platform !== 'win32' || !fs.existsSync(dirPath)) {
    return;
  }

  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop()!;
    const stats = fs.lstatSync(current);
    if (!stats.isDirectory()) {
      continue;
    }

    // OneDrive / Windows sets FILE_ATTRIBUTE_READONLY on synced directories,
    // which Node maps to mode 040444 (missing 0200 write bit) and causes
    // Emscripten NODEFS inside PGlite to fail with EACCES ("Permission denied").
    if ((stats.mode & 0o200) === 0) {
      fs.chmodSync(current, 0o777);
    }

    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        stack.push(path.join(current, entry.name));
      }
    }
  }
}

function cleanStaleLockFiles(normalizedDir: string): void {
  const legacyOwnerPidPath = `${normalizedDir}.owner.pid`;
  if (fs.existsSync(legacyOwnerPidPath)) {
    fs.rmSync(legacyOwnerPidPath, { force: true });
  }

  // Only safe because acquireKernelProcessLock() already guaranteed exclusive ownership.
  const postmasterPidPath = path.join(normalizedDir, 'postmaster.pid');
  if (fs.existsSync(postmasterPidPath)) {
    console.warn(
      `[Database] Removing stale PGlite lock file at "${postmasterPidPath}" (no active owner process detected).`
    );
    fs.rmSync(postmasterPidPath, { force: true });
  }
}

/**
 * Initializes the single-process embedded PGlite instance and wraps it with Drizzle ORM.
 * Must be called once on process startup before accepting HTTP traffic.
 */
export async function initializeDatabase(
  dataDir: string = env.PGLITE_DATA_DIR_RESOLVED
): Promise<AppDatabase> {
  if (drizzleDb && pgliteClient) {
    return drizzleDb;
  }

  const normalizedDir = path.resolve(dataDir);
  fs.mkdirSync(normalizedDir, { recursive: true });

  await acquireKernelProcessLock(normalizedDir);
  ensureWritableDirectoryTree(normalizedDir);
  cleanStaleLockFiles(normalizedDir);

  const stderrLines: string[] = [];

  try {
    const client = await PGlite.create({
      dataDir: normalizedDir,
      onStderr: (line: string) => {
        stderrLines.push(line);
        return false;
      },
    });
    const db = drizzle(client, { schema });

    // Verify database readiness and apply pending idempotent migrations
    await db.execute(sql`SELECT 1 AS ok`);
    await runMigrations(db);

    pgliteClient = client;
    drizzleDb = db;

    return db;
  } catch (error) {
    releaseKernelProcessLock();
    const baseMessage = error instanceof Error ? error.message : String(error);
    const stderrDetails = stderrLines.length > 0 ? `\nPGlite stderr:\n${stderrLines.join('\n')}` : '';
    throw new Error(`Failed to initialize PGlite at "${normalizedDir}": ${baseMessage}${stderrDetails}`, {
      cause: error,
    });
  }
}

/**
 * Returns the active Drizzle database instance. Throws if called before initialization.
 */
export function getDatabase(): AppDatabase {
  if (!drizzleDb) {
    throw new Error('Database has not been initialized. Call initializeDatabase() first.');
  }
  return drizzleDb;
}

/**
 * Executes a simple health query against PGlite via Drizzle ORM.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  if (!drizzleDb) {
    return false;
  }
  try {
    await drizzleDb.execute(sql`SELECT 1 AS ok`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Gracefully flushes and closes the embedded PGlite instance on shutdown.
 */
export async function closeDatabase(): Promise<void> {
  try {
    if (pgliteClient) {
      const client = pgliteClient;
      pgliteClient = null;
      drizzleDb = null;
      await client.close();
    }
  } finally {
    releaseKernelProcessLock();
  }
}
