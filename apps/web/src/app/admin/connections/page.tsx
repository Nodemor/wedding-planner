import type { Metadata } from 'next';
import { SETTING_GROUPS, type SettingsOverview } from '@wedding/shared';
import { ConnectionCard } from '@/components/admin/connection-card';
import { PageHead } from '@/components/workspace/shell';
import { api, requireRole } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Connections' };

export default async function ConnectionsPage() {
  const me = await requireRole('admin');
  const { settings, siteUrl, siteUrlPublic, deliveries, chatToday } = await api<SettingsOverview>('/admin/settings');
  const notes: Record<string, string | null> = {
    payhere: siteUrlPublic ? `PayHere reports payments to ${siteUrl}/hooks/payhere. The site tells it so by itself.` : `PayHere cannot reach ${siteUrl}, so a payment would stay unconfirmed. Put the site online with https first.`,
    bank: null,
    email: deliveries.sent + deliveries.failed + deliveries.queued ? `Last 7 days, email and WhatsApp together: ${deliveries.sent} sent, ${deliveries.failed} failed, ${deliveries.queued} waiting.` : null,
    whatsapp: 'Create a template in WhatsApp Manager under Utility with this text: “Hello {{1}}, there is news about your wedding booking: {{2}}. See it here: {{3}} Thank you.” It can be used once Meta approves it.',
    assistant: `${chatToday} questions went to the assistant today. What visitors type is sent to Anthropic, who keep it for 30 days.`,
    contact: null,
  };
  return (
    <>
      <PageHead title="Connections">Add a key and that part of the site starts working. Keys are stored encrypted, and nobody can read them back here.</PageHead>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        {SETTING_GROUPS.map((g) => (
          <ConnectionCard key={g.id} group={g} states={settings.filter((s) => g.fields.some((f) => f.key === s.key))} note={notes[g.id] ?? null} testTo={g.id === 'email' ? me.email : g.id === 'whatsapp' ? (me.phone ?? '') : null} />
        ))}
      </div>
    </>
  );
}
