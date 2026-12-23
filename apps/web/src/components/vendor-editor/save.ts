import { call } from '@/lib/client';

/** direct: the owner or an admin. propose: an agent, whose changes wait for the vendor. */
export type SaveMode = 'direct' | 'propose';

const snake = (key: string) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Sends only what changed, under the column names portfolio_edits stores. */
export async function proposeChanges(vendorId: string, target: 'vendor' | 'listing', values: Record<string, unknown>, before: object, listingId?: string) {
  const old = before as Record<string, unknown>;
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && JSON.stringify(value) !== JSON.stringify(old[key] ?? undefined)) changes[snake(key)] = value;
  }
  if (Object.keys(changes).length === 0) throw new Error('Nothing has changed yet.');
  await call('POST', `/vendors/${vendorId}/edits`, { target, listingId, changes });
}
