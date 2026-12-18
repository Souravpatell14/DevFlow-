import { sql } from 'drizzle-orm';
import { env } from '../config/env.js';
import { closeDatabase, initializeDatabase } from './index.js';

async function verifyDatabaseConnection(): Promise<void> {
  console.log(`Connecting to PGlite at: ${env.PGLITE_DATA_DIR_RESOLVED}`);
  const db = await initializeDatabase();
  const result = await db.execute(sql`SELECT 1 AS ok, current_database() AS database_name`);
  console.log('PGlite query succeeded:', result.rows);
  await closeDatabase();
  console.log('PGlite closed cleanly.');
}

verifyDatabaseConnection().catch(async (error: unknown) => {
  console.error('PGlite connection check failed:', error);
  await closeDatabase();
  process.exit(1);
});
