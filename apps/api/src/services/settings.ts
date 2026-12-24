import { SETTING_FIELDS, SETTING_GROUPS, type SettingGroupId, type SettingKey, type SettingState } from '@wedding/shared';
import type { Database } from '../db/client';
import { HttpError } from '../lib/errors';
import type { Vault } from '../lib/vault';

const SERVICE = { kind: 'service' } as const;
const CACHE_MS = 15_000;

/**
 * Keys for outside services. What the admin saved on the site wins; environment variables fill
 * the gaps. Values are stored encrypted, and secrets never leave the API again.
 */
export function createSettings(db: Database, vault: Vault, env: NodeJS.ProcessEnv) {
  let cache: { at: number; stored: Map<SettingKey, string> } | null = null;

  async function stored(): Promise<Map<SettingKey, string>> {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.stored;
    const rows = await db.as(SERVICE, (tx) => tx.rows<{ key: SettingKey; value: string }>('select key, value from public.integration_settings'));
    const map = new Map<SettingKey, string>();
    for (const row of rows) {
      const value = vault.open(row.key, row.value);
      // Sealed with an older AUTH_SECRET: treat it as not set, so the admin is asked for it again.
      if (value !== null) map.set(row.key, value);
      else console.warn(`[settings] ${row.key} cannot be read with this server's secret. Enter it again under Connections.`);
    }
    cache = { at: Date.now(), stored: map };
    return map;
  }
  const fromEnv = (field: (typeof SETTING_FIELDS)[number]) => env[field.env]?.trim() || null;

  const settings = {
    async all(): Promise<Record<SettingKey, string | null>> {
      const map = await stored();
      return Object.fromEntries(SETTING_FIELDS.map((f) => [f.key, map.get(f.key) ?? fromEnv(f)])) as Record<SettingKey, string | null>;
    },

    /** The group's values, or null while something it needs is missing. */
    async group(id: SettingGroupId): Promise<Record<SettingKey, string | null> | null> {
      const all = await settings.all();
      const group = SETTING_GROUPS.find((g) => g.id === id)!;
      return group.fields.every((f) => !('required' in f && f.required) || all[f.key]) ? all : null;
    },

    async states(): Promise<SettingState[]> {
      const map = await stored();
      return SETTING_FIELDS.map((f) => {
        const own = map.get(f.key);
        const value = own ?? fromEnv(f);
        const secret = f.type === 'secret';
        return {
          key: f.key,
          source: own !== undefined ? 'site' : value ? 'server' : null,
          value: secret ? null : value,
          // Short secrets would give away too much.
          ending: secret && value && value.length >= 12 ? value.slice(-4) : null,
        };
      });
    },

    async save(values: Partial<Record<SettingKey, string>>, userId: string): Promise<void> {
      for (const field of SETTING_FIELDS) {
        const v = values[field.key];
        if (v && field.type === 'number' && !/^\d{1,6}$/.test(v)) throw new HttpError(400, 'invalid_setting', `${field.label} has to be a number.`);
      }
      const now = await settings.all();
      // Otherwise someone who gets into the admin panel could point the saved password at a server of their own.
      if (values.smtp_host && values.smtp_host !== now.smtp_host && now.smtp_password && !values.smtp_password) {
        throw new HttpError(400, 'password_again', 'Enter the mail password again when you change the server.');
      }
      await db.as(SERVICE, async (tx) => {
        for (const [key, value] of Object.entries(values)) {
          if (value) {
            await tx.rows(
              `insert into public.integration_settings (key, value, updated_by) values ($1, $2, $3::uuid)
               on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now() returning key`,
              [key, vault.seal(key, value), userId],
            );
          } else {
            await tx.rows('delete from public.integration_settings where key = $1 returning key', [key]);
          }
        }
      });
      cache = null;
    },
  };
  return settings;
}
export type Settings = ReturnType<typeof createSettings>;
