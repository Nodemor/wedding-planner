import { z } from 'zod';

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : undefined));

const Env = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    /** Where the API listens. Behind a web server on the same machine: 127.0.0.1. */
    API_HOST: z.string().default('0.0.0.0'),
    /** Any Postgres. Leave empty in development to use the embedded database in DATA_DIR. */
    DATABASE_URL: optionalString,
    /** Embedded database and uploaded photos. */
    DATA_DIR: z.string().default('.data'),
    MIGRATIONS_DIR: z.string().default('../../supabase/migrations'),
    /** Signs sessions. Left empty, the database generates and keeps one. */
    AUTH_SECRET: optionalString.refine((v) => v === undefined || v.length >= 32, { message: 'Use at least 32 characters' }),
    /** The site's public address. Links in messages and the payment gateway use it. */
    SITE_URL: z
      .url({ protocol: /^https?$/ })
      .default('http://localhost:3000')
      .transform((v) => v.replace(/\/+$/, '')),
    APP_NAME: z.string().default('Wedding Platform'),
    /** Opens the keys saved under Connections. Defaults to AUTH_SECRET. */
    SETTINGS_KEY: optionalString.refine((v) => v === undefined || v.length >= 32, { message: 'Use at least 32 characters' }),
    /** Set these three to use Supabase Auth instead of the built-in accounts. */
    SUPABASE_URL: optionalString,
    SUPABASE_ANON_KEY: optionalString,
    SUPABASE_JWT_SECRET: optionalString,
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
    ENABLE_JOBS: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
  })
  .refine((e) => !e.SUPABASE_URL || (e.SUPABASE_ANON_KEY && e.DATABASE_URL), {
    message: 'SUPABASE_URL also needs SUPABASE_ANON_KEY and DATABASE_URL (the project\'s Postgres connection string)',
  })
  .refine((e) => !e.SUPABASE_URL || e.SETTINGS_KEY || e.AUTH_SECRET, { message: 'With SUPABASE_URL, also set SETTINGS_KEY (at least 32 characters)' })
  .refine((e) => e.NODE_ENV !== 'production' || e.DATABASE_URL, {
    message: 'Set DATABASE_URL in production. The embedded database is for development.',
  });

export type Config = z.output<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = Env.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
