import { internationalPhone } from '@wedding/shared';
import { HttpError } from '../lib/errors';
import type { Settings } from './settings';

const GRAPH = 'https://graph.facebook.com/v25.0';

/** The provider refused this message for good, so trying again is pointless. */
export class PermanentSendError extends Error {}

/** Template values: one line, no long gaps, no empty strings. WhatsApp refuses the message otherwise. */
const value = (s: string, max: number) => (s.replace(/\s+/g, ' ').trim() || '-').slice(0, max);

/**
 * WhatsApp Cloud API. A business may only start a conversation with a template that Meta has
 * approved, so every message uses one template with three values: name, news and link.
 */
export function createWhatsapp(settings: Settings, siteUrl: string, doFetch: typeof fetch = fetch) {
  return {
    ready: async () => (await settings.group('whatsapp')) !== null,
    async send(message: { to: string; name?: string | null; text: string; href?: string | null }): Promise<void> {
      const s = await settings.group('whatsapp');
      if (!s) throw new HttpError(409, 'whatsapp_not_set_up', 'WhatsApp is not set up yet.');
      const to = internationalPhone(message.to);
      if (!to) throw new PermanentSendError('That is not a complete phone number.');
      const text = (t: string, max: number) => ({ type: 'text', text: value(t, max) });
      const res = await doFetch(`${GRAPH}/${encodeURIComponent(s.whatsapp_phone_number_id!)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${s.whatsapp_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name: s.whatsapp_template,
            language: { code: s.whatsapp_language ?? 'en' },
            components: [{ type: 'body', parameters: [text(message.name?.split(' ')[0] ?? 'there', 60), text(message.text, 400), text(siteUrl + (message.href ?? '/'), 300)] }],
          },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return;
      const body = (await res.json().catch(() => null)) as { error?: { message?: string; error_data?: { details?: string } } } | null;
      const reason = `WhatsApp said: ${body?.error?.error_data?.details ?? body?.error?.message ?? `error ${res.status}`}`.slice(0, 300);
      if (res.status === 429 || res.status >= 500) throw new Error(reason);
      throw new PermanentSendError(reason);
    },
  };
}
export type Whatsapp = ReturnType<typeof createWhatsapp>;
