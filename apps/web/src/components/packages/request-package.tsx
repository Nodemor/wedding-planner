'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Wedding, WeddingPackage } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { formatShortDate } from '@/lib/dates';
import { plural } from '@/lib/format';

/** Requests every vendor in a package for the couple's date, all or nothing. */
export function RequestPackage({ pack, weddings, guest, today }: { pack: WeddingPackage; weddings: Wedding[]; guest: boolean; today: string }) {
  const { run, pending, error } = useAction();
  const router = useRouter();
  const [weddingId, setWeddingId] = useState(weddings[0]?.id ?? 'new');
  if (guest) {
    return (
      <Button asChild variant="flame" className="mt-4">
        <Link href="/signup?next=/packages">Create an account to book</Link>
      </Button>
    );
  }
  return (
    <Dialog
      title={`Book ${pack.title}`}
      trigger={(open) => (
        <Button variant="flame" className="mt-4" onClick={open}>
          Book this package
        </Button>
      )}
    >
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(
              async () => {
                const id =
                  weddingId !== 'new'
                    ? weddingId
                    : (await call<Wedding>('POST', '/weddings', { weddingDate: f.weddingDate, area: pack.area, guestCount: toNumber(f.guestCount) })).id;
                return call<{ requested: number; tasks: number }>('POST', `/weddings/${id}/package`, { packageId: pack.id });
              },
              { done: (r) => `${plural(r.requested, 'vendor', 'vendors')} requested${r.tasks ? `, ${r.tasks} left for your agent to match` : ''}`, onDone: () => { close(); router.push('/plan'); } },
            );
          }}
        >
          <p className="text-ink-soft">
            Every vendor in the package who is free on your date gets a request. Your agent finds a match for any who are not.
          </p>
          {weddings.length ? (
            <Field label="For which wedding?">
              <Select value={weddingId} onChange={(e) => setWeddingId(e.target.value)}>
                {weddings.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title ?? 'Our wedding'}, {formatShortDate(w.weddingDate)}
                  </option>
                ))}
                <option value="new">A new plan</option>
              </Select>
            </Field>
          ) : null}
          {weddingId === 'new' ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Wedding date">
                <Input name="weddingDate" type="date" min={today} required />
              </Field>
              <Field label="Guests">
                <Input name="guestCount" type="number" min={1} max={5000} required />
              </Field>
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-kumkum">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? 'Requesting every vendor' : 'Request all vendors'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
