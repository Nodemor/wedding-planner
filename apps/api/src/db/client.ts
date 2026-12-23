import { fromDbError, HttpError } from '../lib/errors';

/** Who a transaction runs as. Postgres row-level security decides what they can see and change. */
export type Caller =
  | { kind: 'anon' }
  | { kind: 'user'; userId: string }
  /** Background jobs: the service role, which bypasses RLS. */
  | { kind: 'service' }
  /** The database owner: migrations, sign-in and seeding only. Never use it for a request's data. */
  | { kind: 'owner' };

/** The driver-specific part: PGlite (embedded) or a pg pool. */
export interface Driver {
  transaction<T>(fn: (query: RawQuery) => Promise<T>): Promise<T>;
  /** Runs a script with several statements. */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}
export type RawQuery = (sql: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

export interface Tx {
  /**
   * Runs one statement and returns its rows as Postgres would serialise them to JSON: numbers
   * are numbers, dates are YYYY-MM-DD, timestamps are ISO strings. Same shapes as PostgREST,
   * and identical for both drivers.
   */
  rows<T>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T>(sql: string, params?: unknown[]): Promise<T | null>;
}

const isDbError = (err: unknown): err is { code: string; message: string } =>
  err instanceof Error && 'code' in err && typeof err.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code);

export class Database {
  constructor(private readonly driver: Driver) {}

  async as<T>(caller: Caller, fn: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.driver.transaction(async (query) => {
        if (caller.kind !== 'owner') {
          const role = caller.kind === 'user' ? 'authenticated' : caller.kind === 'service' ? 'service_role' : 'anon';
          const claims = { role, ...(caller.kind === 'user' ? { sub: caller.userId } : {}) };
          await query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
          await query(`set local role ${role}`);
        }
        const rows = async <R>(sql: string, params: unknown[] = []): Promise<R[]> => {
          const [res] = await query(`with q as (${sql}) select coalesce(json_agg(q), '[]'::json)::text as j from q`, params);
          return JSON.parse(String(res?.j ?? '[]')) as R[];
        };
        return fn({ rows, one: async <R>(sql: string, params?: unknown[]) => (await rows<R>(sql, params))[0] ?? null });
      });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      if (isDbError(err)) throw fromDbError(err);
      throw err;
    }
  }

  exec(sql: string): Promise<void> {
    return this.driver.exec(sql);
  }

  close(): Promise<void> {
    return this.driver.close();
  }
}
