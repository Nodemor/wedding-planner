import type { Delivery } from '@wedding/shared';
import type { Database } from '../db/client';
import { camelize } from '../lib/case';
import type { Mailer } from './mailer';
import { PermanentSendError, type Whatsapp } from './whatsapp';

const SERVICE = { kind: 'service' } as const;
/** Minutes to wait after each failed try. After the last one we give up. */
const RETRY_MINUTES = [1, 5, 30, 120];
const TOO_OLD_MS = 24 * 60 * 60_000;

interface Due {
  id: string;
  channel: 'email' | 'whatsapp';
  attempts: number;
  createdAt: string;
  title: string;
  body: string | null;
  href: string | null;
  fullName: string | null;
  phone: string | null;
  email: string | null;
}

/** Domains reserved for tests and examples (RFC 2606). The demo accounts use one. */
const isTestAddress = (email: string) => /\.(test|example|invalid|localhost)$/i.test(email);

/**
 * Sends the queue that a database trigger fills from notifications. A message survives a restart
 * and a mail server that is down for a while; a request never waits for it.
 */
export function createDeliveries(db: Database, mailer: Mailer, whatsapp: Whatsapp) {
  const finish = (id: string, status: Delivery['status'], error: string | null, waitMinutes = 0) =>
    db.as(SERVICE, (tx) =>
      tx.rows(
        `update public.deliveries set status = $2::public.delivery_status, error = $3, next_attempt_at = now() + make_interval(mins => $4::int),
           sent_at = case when $2 = 'sent' then now() end where id = $1::uuid returning id`,
        [id, status, error, waitMinutes],
      ),
    );

  async function deliver(d: Due): Promise<void> {
    const channel = d.channel === 'email' ? mailer : whatsapp;
    if (!(await channel.ready())) return void (await finish(d.id, 'skipped', d.channel === 'email' ? 'Email is not set up.' : 'WhatsApp is not set up.'));
    if (Date.now() - Date.parse(d.createdAt) > TOO_OLD_MS) return void (await finish(d.id, 'skipped', 'Too old to be useful.'));
    try {
      if (d.channel === 'email') {
        if (!d.email || isTestAddress(d.email)) return void (await finish(d.id, 'skipped', 'Not a real email address.'));
        await mailer.send({ to: d.email, name: d.fullName, subject: d.title, body: d.body, href: d.href, action: 'See it on the site' });
      } else {
        await whatsapp.send({ to: d.phone ?? '', name: d.fullName, text: d.body ? `${d.title}. ${d.body}` : d.title, href: d.href });
      }
      await finish(d.id, 'sent', null);
    } catch (err) {
      const reason = (err instanceof Error ? err.message : String(err)).slice(0, 300);
      const wait = RETRY_MINUTES[d.attempts - 1];
      const permanent = err instanceof PermanentSendError || wait === undefined;
      console.warn(`[deliveries] ${d.channel} ${d.id} ${permanent ? 'failed' : `failed, next try in ${wait} min`}: ${reason}`);
      await finish(d.id, permanent ? 'failed' : 'queued', reason, wait ?? 0);
    }
  }

  return {
    /** Sends what is due and returns how many it handled. */
    async run(limit = 20): Promise<number> {
      const due = camelize(await db.as(SERVICE, (tx) => tx.rows('select * from public.claim_deliveries($1::int)', [limit]))) as Due[];
      for (const d of due) await deliver(d);
      return due.length;
    },
    async recent(): Promise<Delivery[]> {
      const rows = await db.as(SERVICE, (tx) =>
        tx.rows(`select d.id, d.channel, d.status, d.attempts, d.error, d.created_at, d.sent_at, n.title, p.full_name
                 from public.deliveries d join public.notifications n on n.id = d.notification_id join public.profiles p on p.id = n.user_id
                 order by d.created_at desc limit 100`),
      );
      return camelize(rows) as Delivery[];
    },
    counts: async () =>
      (await db.as(SERVICE, (tx) =>
        tx.one<{ queued: number; sent: number; failed: number }>(`
          select count(*) filter (where status in ('queued', 'sending'))::int as queued, count(*) filter (where status = 'sent')::int as sent,
                 count(*) filter (where status = 'failed')::int as failed
          from public.deliveries where created_at > now() - interval '7 days'`),
      ))!,
  };
}
export type Deliveries = ReturnType<typeof createDeliveries>;
