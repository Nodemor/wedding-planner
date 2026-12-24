import path from 'node:path';
import { createApp } from './app';
import { loadConfig } from './config';
import type { Database } from './db/client';
import { loadEnvFiles, openDatabase } from './db/open';
import { isDemo, seedDemo } from './db/seed';
import { startJobs } from './jobs';
import { createSystemRepo } from './repos';
import { createServices } from './services';

/** `make-admin <email>`: gives an existing account the admin panel. The first admin has nobody else to ask. */
async function makeAdmin(db: Database, email: string | undefined) {
  if (!email) throw new Error('Usage: make-admin <email>');
  const row = await db.as({ kind: 'owner' }, (tx) =>
    tx.one(`update public.profiles p set role = 'admin' from auth.users u where u.id = p.id and u.email = lower($1) returning p.id`, [email]),
  );
  if (!row) throw new Error(`No account uses ${email}. Sign up on the site first, then run this again.`);
  console.info(`${email} is now an admin. Sign out and in again to see the admin panel.`);
}

/** `reset-two-step <email>`: for someone who lost their phone and their recovery codes. Check who is asking first. */
async function resetTwoStep(db: Database, email: string | undefined) {
  if (!email) throw new Error('Usage: reset-two-step <email>');
  const row = await db.as({ kind: 'owner' }, (tx) =>
    tx.one(
      `update public.account_security s set totp_secret = null, totp_enabled_at = null, totp_last_step = null, recovery_codes = '{}'
       from auth.users u where u.id = s.user_id and u.email = lower($1) returning s.user_id`,
      [email],
    ),
  );
  console.info(row ? `Two-step sign-in is off for ${email}.` : `${email} does not use two-step sign-in.`);
}

async function main() {
  loadEnvFiles();
  const config = loadConfig();
  const { db, auth, secret, embedded } = await openDatabase(config);

  if (process.argv[2] === 'make-admin') {
    await makeAdmin(db, process.argv[3]).finally(() => db.close());
    return;
  }
  if (process.argv[2] === 'reset-two-step') {
    await resetTwoStep(db, process.argv[3]).finally(() => db.close());
    return;
  }

  // A fresh development database gets demo vendors and accounts. Never a real Postgres server.
  if (embedded && (await seedDemo(db))) console.info('[db] added demo data. Sign-ins are listed in README.md.');

  const services = createServices({ db, auth, secret, siteUrl: config.SITE_URL, appName: config.APP_NAME, env: process.env });
  const app = createApp({
    services,
    corsOrigins: config.CORS_ORIGINS,
    uploadsDir: path.resolve(config.DATA_DIR, 'uploads'),
    slipsDir: path.resolve(config.DATA_DIR, 'slips'),
    allowTestPayments: config.NODE_ENV !== 'production',
    isDemo: () => isDemo(db),
    exposeInternals: config.NODE_ENV !== 'production',
  });

  const server = app.listen(config.API_PORT, config.API_HOST, () => {
    console.info(`[api] listening on http://localhost:${config.API_PORT} (${embedded ? 'embedded database' : 'Postgres'})`);
  });
  const stopJobs = config.ENABLE_JOBS ? startJobs(createSystemRepo(db), services.deliveries) : () => {};

  const shutdown = (signal: string) => {
    console.info(`[api] ${signal} received, shutting down`);
    stopJobs();
    server.close(() => void db.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
