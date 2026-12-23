import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Database } from './client';
import { SUPABASE_SHIM } from './shim.sql';

/**
 * Applies supabase/migrations to a database that is not managed by Supabase. Each file runs
 * once, in name order. Supabase projects use `npx supabase db push` instead.
 */
export async function migrate(db: Database, dir: string): Promise<string[]> {
  await db.exec(SUPABASE_SHIM);
  const done = new Set(
    (await db.as({ kind: 'owner' }, (tx) => tx.rows<{ name: string }>('select name from app_meta.migrations'))).map((r) => r.name),
  );
  const applied: string[] = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue;
    const sql = readFileSync(path.join(dir, name), 'utf8');
    // One script, one implicit transaction: a failing migration leaves nothing behind. New enum
    // values cannot be used in the transaction that adds them, which is why those get their own file.
    await db.exec(`begin;\n${sql}\n;insert into app_meta.migrations (name) values ('${name.replaceAll("'", "''")}');\ncommit;`);
    applied.push(name);
  }
  return applied;
}
