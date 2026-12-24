import path from 'node:path';
import { localAuth, serverSecret, type AuthService } from '../auth/service';
import { supabaseAuth } from '../auth/supabase';
import type { Config } from '../config';
import { Database } from './client';
import { pgDriver, pgliteDriver } from './drivers';
import { migrate } from './migrate';

/** Opens the database the config asks for, brings its schema up to date and picks the auth service. */
export async function openDatabase(config: Config): Promise<{ db: Database; auth: AuthService; secret: string; embedded: boolean }> {
  const embedded = !config.DATABASE_URL;
  const db = new Database(
    config.DATABASE_URL ? await pgDriver(config.DATABASE_URL) : await pgliteDriver(path.resolve(config.DATA_DIR, 'pg')),
  );
  if (config.SUPABASE_URL && config.SUPABASE_ANON_KEY) {
    // Supabase already has auth.users and its roles; `npx supabase db push` applies the migrations.
    const auth = supabaseAuth({ url: config.SUPABASE_URL, anonKey: config.SUPABASE_ANON_KEY, jwtSecret: config.SUPABASE_JWT_SECRET });
    return { db, auth, secret: (config.SETTINGS_KEY ?? config.AUTH_SECRET)!, embedded };
  }
  const applied = await migrate(db, path.resolve(config.MIGRATIONS_DIR));
  if (applied.length > 0) console.info(`[db] applied ${applied.length} migration(s): ${applied.join(', ')}`);
  const secret = await serverSecret(db, config.AUTH_SECRET);
  return { db, auth: await localAuth(db, secret, config.APP_NAME), secret: config.SETTINGS_KEY ?? secret, embedded };
}

/** Local dev: reads apps/api/.env, then the repo-root .env. In Docker, env comes from compose. */
export function loadEnvFiles(): void {
  for (const file of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(file);
    } catch {
      // file is optional
    }
  }
}
