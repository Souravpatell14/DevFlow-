import type { Server } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { closeDatabase, initializeDatabase } from './database/index.js';
import { sseHub } from './modules/events/sseHub.js';

let server: Server | null = null;
let isShuttingDown = false;

async function startServer(): Promise<void> {
  // Initialize PGlite + Drizzle ORM before opening HTTP traffic
  await initializeDatabase();
  console.log(`PGlite initialized at ${env.PGLITE_DATA_DIR_RESOLVED}`);

  const app = createApp();

  server = app.listen(env.PORT, () => {
    console.log(`DevFlow API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`Received ${signal}. Shutting down gracefully...`);

  try {
    sseHub.closeAll();
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => {
          if (err) {
            reject(err);
            return;
          }
          resolve();
        });
      });
    }
    await closeDatabase();
    console.log('HTTP server and PGlite closed cleanly.');
    process.exit(0);
  } catch (error) {
    console.error('Error during graceful shutdown:', error);
    process.exit(1);
  }
}

for (const signal of ['SIGTERM', 'SIGINT', 'SIGBREAK'] as const) {
  process.on(signal, () => {
    void shutdown(signal);
  });
}

startServer().catch(async (error: unknown) => {
  console.error('Failed to start DevFlow API:', error);
  await closeDatabase();
  process.exit(1);
});
