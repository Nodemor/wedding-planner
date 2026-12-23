'use client';

import type { PortfolioEdit } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/status';
import { call, useAction } from '@/lib/client';
import { formatWhen } from '@/lib/format';

const LABELS: Record<string, string> = {
  business_name: 'Business name', tagline: 'One line', description: 'Description', phone: 'Phone', email: 'Email', website: 'Website', cover_image_url: 'Main photo',
  cancellation_policy: 'Cancellation policy', attributes: 'Details', title: 'Name', capacity: 'Guests', base_price: 'Price from', pricing: 'Pricing', price_unit: 'Counted', is_active: 'Shown to couples', url: 'Photo',
};
const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return 'empty';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${show(x)}`).join('; ');
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return String(v);
};

export function EditList({ edits, canReview, empty }: { edits: PortfolioEdit[]; canReview: boolean; empty: string }) {
  const { run, pending } = useAction();
  if (!edits.length) return <Empty title="No changes waiting">{empty}</Empty>;
  const review = (e: PortfolioEdit, approve: boolean) => run(() => call('POST', `/portfolio-edits/${e.id}/review`, { approve }), { done: approve ? 'Approved. It is live now' : 'Turned down' });
  return (
    <ul className="space-y-3">
      {edits.map((e) => (
        <li key={e.id} className="rounded-lg bg-petal p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-display text-lg font-bold">{e.listingTitle ?? 'Business profile'}</h3>
            <p className="text-ink-soft">
              {e.status === 'pending' ? 'Waiting for the vendor' : e.status === 'approved' ? 'Live' : 'Turned down'}, {e.editorName ? `${e.editorName}, ` : ''}
              {formatWhen(e.createdAt)}
            </p>
          </div>
          {e.note ? <p className="mt-1">{e.note}</p> : null}
          <dl className="mt-3 space-y-2">
            {Object.entries(e.changes).map(([key, value]) => (
              <div key={key}>
                <dt className="text-sm text-ink-soft">{LABELS[key] ?? key}</dt>
                <dd className="break-words">
                  {e.previous && key in e.previous ? <del className="mr-2 text-ink-soft decoration-mauve">{show(e.previous[key])}</del> : null}
                  <ins className="no-underline">{show(value)}</ins>
                </dd>
              </div>
            ))}
          </dl>
          {canReview && e.status === 'pending' ? (
            <div className="mt-4 flex gap-2">
              <Button size="sm" disabled={pending} onClick={() => review(e, true)}>
                Approve
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => review(e, false)}>
                Turn down
              </Button>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
