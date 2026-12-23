'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AREAS, type Wedding } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { isIsoDate } from '@/lib/dates';
import { clearDraft, readDraft, type WeddingDraft } from '@/lib/draft';

const body = (f: Record<string, string>, empty: null | undefined) => ({
  title: f.title,
  weddingDate: f.weddingDate,
  area: f.area,
  guestCount: toNumber(f.guestCount) ?? empty,
  budget: toNumber(f.budget) ?? empty,
  notes: f.notes ?? empty,
});

function Fields({ w, today }: { w: Partial<Wedding>; today: string }) {
  return (
    <>
      <Field label="Names on the plan">
        <Input name="title" defaultValue={w.title ?? undefined} placeholder="Nimasha and Kasun" maxLength={120} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Wedding date">
          <Input name="weddingDate" type="date" min={today} required defaultValue={w.weddingDate} />
        </Field>
        <Field label="Where">
          <Select name="area" defaultValue={w.area ?? 'Matara'}>
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
        <Field label="Guests" hint="A rough count is fine. Halls are priced by it.">
          <Input name="guestCount" type="number" min={1} max={5000} defaultValue={w.guestCount ?? undefined} />
        </Field>
        <Field label="Budget (LKR)" hint="Optional. Only you and your agent see it.">
          <Input name="budget" type="number" min={0} step="any" defaultValue={w.budget ?? undefined} />
        </Field>
      </div>
      <Field label="Anything your agent should know?">
        <Textarea name="notes" rows={3} maxLength={4000} defaultValue={w.notes ?? undefined} />
      </Field>
    </>
  );
}

export function CreateWedding({ today }: { today: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [draft, setDraft] = useState<WeddingDraft | null>(null);
  useEffect(() => setDraft(readDraft()), []);
  return (
    <form
      key={draft ? 'draft' : 'empty'}
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        run(() => call<Wedding>('POST', '/weddings', body(f, undefined)), {
          done: 'Your plan is open',
          onDone: (w) => {
            clearDraft();
            router.push(`/plan/${w.id}`);
          },
        });
      }}
    >
      <Fields today={today} w={{ title: draft?.title || null, weddingDate: isIsoDate(draft?.date) ? draft.date : undefined }} />
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Opening your plan' : 'Open our plan'}
      </Button>
    </form>
  );
}

export function EditWedding({ wedding, today }: { wedding: Wedding; today: string }) {
  const { run, pending, error } = useAction();
  return (
    <Dialog title="Wedding details" trigger={(open) => <Button variant="outline" onClick={open}>Edit details</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(() => call('PATCH', `/weddings/${wedding.id}`, body(f, null)), { done: 'Details saved', onDone: close });
          }}
        >
          <Fields today={today} w={wedding} />
          {error ? (
            <p role="alert" className="text-kumkum">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving' : 'Save details'}
            </Button>
            {(wedding.bookingCount ?? 0) === 0 && wedding.status === 'planning' ? (
              <HoldButton className="h-9 border-0 px-3" disabled={pending} onHold={() => run(() => call('PATCH', `/weddings/${wedding.id}`, { status: 'cancelled' }), { done: 'Plan closed', onDone: close })}>
                Hold to close this plan
              </HoldButton>
            ) : null}
          </div>
        </form>
      )}
    </Dialog>
  );
}
