'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { AREAS, VENDOR_CATEGORY_LABELS, type Listing, type VendorCategory, type WeddingPackage } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { formatLKR, spoken } from '@/lib/format';

interface Row {
  key: number;
  /** "listing:<id>" or "category:<name>" */
  pick: string;
  quantity: string;
  gigId: string | null;
  price: number | null;
  notes: string | null;
}
let nextKey = 1;
const blank = (): Row => ({ key: nextKey++, pick: '', quantity: '1', gigId: null, price: null, notes: null });

function PackageForm({ pack, listings, categories, close }: { pack?: WeddingPackage; listings: Listing[]; categories: VendorCategory[]; close: () => void }) {
  const { run, pending, error } = useAction();
  const [rows, setRows] = useState<Row[]>(
    () => pack?.items.map((i) => ({ key: nextKey++, pick: i.listingId ? `listing:${i.listingId}` : `category:${i.category}`, quantity: String(i.quantity), gigId: i.gigId, price: i.price, notes: i.notes })) ?? [blank()],
  );
  const patch = (key: number, change: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const priceOf = (r: Row) => {
    if (r.price !== null) return r.price;
    const l = listings.find((x) => `listing:${x.id}` === r.pick);
    return l?.basePrice ? l.basePrice * (l.pricing === 'flat' ? 1 : Number(r.quantity) || 1) : 0;
  };
  const sum = rows.reduce((s, r) => s + priceOf(r), 0);
  const byCategory = categories.map((c) => [c, listings.filter((l) => l.vendor?.category === c)] as const);

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = formText(form);
        const body = {
          title: f.title,
          description: f.description,
          area: f.area,
          price: toNumber(f.price),
          isPublished: new FormData(form).get('published') === 'on',
          items: rows
            .filter((r) => r.pick)
            .map((r) => {
              const [kind, id] = r.pick.split(':') as ['listing' | 'category', string];
              return {
                ...(kind === 'listing' ? { listingId: id, category: listings.find((l) => l.id === id)?.vendor?.category } : { category: id }),
                ...(r.gigId ? { gigId: r.gigId } : {}),
                ...(r.price !== null ? { price: r.price } : {}),
                ...(r.notes ? { notes: r.notes } : {}),
                quantity: Number(r.quantity) || 1,
              };
            }),
        };
        run(() => call(pack ? 'PUT' : 'POST', pack ? `/packages/${pack.id}` : '/packages', body), { done: pack ? 'Package saved' : 'Package added', onDone: close });
      }}
    >
      <div className="grid gap-5 sm:grid-cols-[1fr_12rem]">
        <Field label="Name">
          <Input name="title" required minLength={2} maxLength={120} defaultValue={pack?.title} />
        </Field>
        <Field label="Area">
          <Select name="area" defaultValue={pack?.area ?? 'Matara'}>
            {AREAS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Description" hint="Say how many guests the price covers.">
        <Textarea name="description" rows={2} maxLength={2000} defaultValue={pack?.description ?? ''} />
      </Field>
      <fieldset>
        <legend className="font-display text-lg font-bold">What is in it</legend>
        <ul className="mt-2 space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="flex items-center gap-2">
              <Select aria-label={`Vendor ${i + 1}`} required value={r.pick} onChange={(e) => patch(r.key, { pick: e.target.value, gigId: null, price: null })} className="min-w-0 flex-1">
                <option value="">Choose</option>
                {byCategory.map(([c, list]) => (
                  <optgroup key={c} label={spoken(VENDOR_CATEGORY_LABELS[c])}>
                    <option value={`category:${c}`}>The couple chooses</option>
                    {list.map((l) => (
                      <option key={l.id} value={`listing:${l.id}`}>
                        {l.vendor?.businessName}: {l.title}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              <Input aria-label={`Quantity ${i + 1}`} type="number" min={1} value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value, price: null })} className="w-24" />
              <button type="button" disabled={rows.length === 1} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} className="rounded-full p-2 text-ink-soft hover:text-kumkum disabled:opacity-30">
                <Trash2 className="size-4.5" aria-hidden="true" />
                <span className="sr-only">Remove vendor {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button variant="link" className="mt-2" onClick={() => setRows((all) => [...all, blank()])}>
          Add another vendor
        </Button>
      </fieldset>
      <Field label="Package price (LKR)" hint={`Bought separately these come to about ${formatLKR(sum)}.`}>
        <Input name="price" type="number" min={0} step="any" defaultValue={pack?.price ?? undefined} />
      </Field>
      <Checkbox name="published" label="Show to couples" defaultChecked={pack?.isPublished} />
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-between gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving' : pack ? 'Save package' : 'Add package'}
        </Button>
        {pack ? (
          <HoldButton className="border-0" disabled={pending} onHold={() => run(() => call('DELETE', `/packages/${pack.id}`), { done: 'Package deleted', onDone: close })}>
            Hold to delete
          </HoldButton>
        ) : null}
      </div>
    </form>
  );
}

export function PackageEditor({ pack, listings, categories, className }: { pack?: WeddingPackage; listings: Listing[]; categories: VendorCategory[]; className?: string }) {
  return (
    <Dialog
      wide
      title={pack ? `Edit ${pack.title}` : 'New package'}
      trigger={(open) =>
        pack ? (
          <button type="button" onClick={open} className={className}>
            {pack.title}
          </button>
        ) : (
          <Button onClick={open}>New package</Button>
        )
      }
    >
      {(close) => <PackageForm pack={pack} listings={listings} categories={categories} close={close} />}
    </Dialog>
  );
}
