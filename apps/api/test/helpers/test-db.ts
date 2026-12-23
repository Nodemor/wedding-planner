import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Database, type Caller } from '../../src/db/client';
import { pgDriver, pgliteDriver } from '../../src/db/drivers';
import { migrate } from '../../src/db/migrate';

const MIGRATIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../supabase/migrations');
export const OWNER: Caller = { kind: 'owner' };
export const asUser = (userId: string): Caller => ({ kind: 'user', userId });

/**
 * A database with the real migrations applied: in memory by default, or the disposable LOCAL
 * Postgres in TEST_DATABASE_URL (which also makes the double-booking race truly concurrent).
 */
export async function createTestDb(): Promise<Database> {
  const url = process.env.TEST_DATABASE_URL;
  if (url && !['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname)) {
    throw new Error('Refusing to run tests against a database that is not on this machine.');
  }
  const db = new Database(url ? await pgDriver(url) : await pgliteDriver());
  await migrate(db, MIGRATIONS);
  return db;
}
