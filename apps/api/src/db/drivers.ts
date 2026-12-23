import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { Driver } from './client';

/**
 * Embedded Postgres (PGlite) for development and tests: no Docker, no server. The data lives in
 * `dir`, or in memory when it is omitted. One process at a time may open a directory.
 */
export async function pgliteDriver(dir?: string): Promise<Driver> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) mkdirSync(path.dirname(dir), { recursive: true });
  const db = await PGlite.create(dir);
  return {
    transaction: (fn) =>
      db.transaction((tx) => fn(async (sql, params) => (await tx.query<Record<string, unknown>>(sql, params)).rows)),
    exec: async (sql) => {
      await db.exec(sql);
    },
    close: () => db.close(),
  };
}

/** Any Postgres server, Supabase included (use the direct or the transaction pooler URL). */
export async function pgDriver(connectionString: string): Promise<Driver> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  return {
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await fn(async (sql, params) => (await client.query(sql, params)).rows);
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    exec: async (sql) => {
      await pool.query(sql);
    },
    close: () => pool.end(),
  };
}
