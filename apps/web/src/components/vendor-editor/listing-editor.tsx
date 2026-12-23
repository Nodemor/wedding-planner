'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Gig, ListingDetail, PricingModel, Vendor } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { HoldButton } from '@/components/ui/hold-button';
import { Empty } from '@/components/ui/status';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { formatPrice, plural, priceUnit } from '@/lib/format';
import { CATEGORY_TEMPLATES } from '@/lib/templates';
import { FactInputs, readFacts } from './facts';
import { PhotoUpload } from './photo-upload';
import { proposeChanges, type SaveMode } from './save';

const Problem = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="text-kumkum">
      {text}
    </p>
  ) : null;

function ListingForm({ vendor, listing, mode, close }: { vendor: Vendor; listing?: ListingDetail; mode: SaveMode; close: () => void }) {
  const { run, pending, error } = useAction();
  const template = CATEGORY_TEMPLATES[vendor.category];
  const [pricing, setPricing] = useState<PricingModel>(listing?.pricing ?? (vendor.category === 'venue_hotel' ? 'per_guest' : 'flat'));
  const facts = template.listingFacts.filter((f) => f.key !== 'capacity');
  const hasCapacity = template.listingFacts.some((f) => f.key === 'capacity');
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        const values = {
          title: f.title,
          description: f.description,
          capacity: toNumber(f.capacity),
          basePrice: toNumber(f.basePrice),
          pricing,
          priceUnit: pricing === 'per_unit' ? f.priceUnit : undefined,
          attributes: readFacts(facts, f, listing?.attributes ?? {}),
        };
        if (!listing) run(() => call('POST', `/vendors/${vendor.id}/listings`, { ...values, kind: template.itemNoun }), { done: `${values.title} added`, onDone: close });
        else if (mode === 'propose') run(() => proposeChanges(vendor.id, 'listing', values, listing, listing.id), { done: 'Sent to the vendor to approve', onDone: close });
        else run(() => call('PATCH', `/listings/${listing.id}`, values), { done: 'Changes saved', onDone: close });
      }}
    >
      <Field label="Name">
        <Input name="title" required minLength={2} maxLength={120} defaultValue={listing?.title} />
      </Field>
      <Field label="Description">
        <Textarea name="description" rows={3} maxLength={4000} defaultValue={listing?.description ?? ''} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="How is it priced?">
          <Select value={pricing} onChange={(e) => setPricing(e.target.value as PricingModel)}>
            <option value="flat">One price per booking</option>
            <option value="per_guest">Per guest</option>
            <option value="per_unit">By quantity</option>
          </Select>
        </Field>
        {pricing === 'per_unit' ? (
          <Field label="Quantity is counted" hint="For example, per kilo">
            <Input name="priceUnit" required minLength={2} maxLength={40} defaultValue={listing?.priceUnit ?? template.priceUnit} />
          </Field>
        ) : null}
        <Field label="Price from (LKR)">
          <Input name="basePrice" type="number" min={0} step="any" required defaultValue={listing?.basePrice ?? undefined} />
        </Field>
        {hasCapacity ? (
          <Field label="Most guests it holds">
            <Input name="capacity" type="number" min={1} defaultValue={listing?.capacity ?? undefined} />
          </Field>
        ) : null}
        <FactInputs fields={facts} values={listing?.attributes ?? {}} />
      </div>
      <Problem text={error} />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving' : !listing ? `Add ${template.itemNoun}` : mode === 'propose' ? 'Send to the vendor' : 'Save changes'}
      </Button>
    </form>
  );
}

function GigForm({ listing, gig, close }: { listing: ListingDetail; gig?: Gig; close: () => void }) {
  const { run, pending, error } = useAction();
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = formText(e.currentTarget);
        const values = {
          title: f.title,
          description: f.description,
          price: toNumber(f.price),
          inclusions: (f.inclusions ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
          durationHours: toNumber(f.durationHours),
        };
        run(() => (gig ? call('PATCH', `/listings/gigs/${gig.id}`, values) : call('POST', `/listings/${listing.id}/gigs`, values)), { done: gig ? 'Option saved' : 'Option added', onDone: close });
      }}
    >
      <Field label="Name">
        <Input name="title" required minLength={2} maxLength={120} defaultValue={gig?.title} placeholder="Evening reception" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={`Price (LKR${priceUnit(listing) ? ` ${priceUnit(listing)}` : ''})`}>
          <Input name="price" type="number" min={0} step="any" required defaultValue={gig?.price} />
        </Field>
        <Field label="Hours">
          <Input name="durationHours" type="number" min={0.5} max={999} step={0.5} defaultValue={gig?.durationHours ?? undefined} />
        </Field>
      </div>
      <Field label="What is included" hint="One per line">
        <Textarea name="inclusions" rows={4} defaultValue={gig?.inclusions.join('\n')} />
      </Field>
      <Field label="Description">
        <Textarea name="description" rows={2} maxLength={2000} defaultValue={gig?.description ?? ''} />
      </Field>
      <Problem text={error} />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving' : gig ? 'Save option' : 'Add option'}
      </Button>
    </form>
  );
}

function ListingPanel({ vendor, listing, mode }: { vendor: Vendor; listing: ListingDetail; mode: SaveMode }) {
  const { run, pending } = useAction();
  const router = useRouter();
  const direct = mode === 'direct';
  return (
    <article className="rounded-lg bg-petal p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-heading">{listing.title}</h3>
          <p className="text-ink-soft">
            {listing.basePrice !== null ? formatPrice(listing.basePrice, priceUnit(listing)) : 'No price yet'}
            {listing.capacity ? `, up to ${listing.capacity} guests` : ''}
            {listing.isActive ? '' : '. Hidden from couples'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Dialog wide title={`Edit ${listing.title}`} trigger={(open) => <Button size="sm" variant="outline" onClick={open}>{direct ? 'Edit' : 'Suggest changes'}</Button>}>
            {(close) => <ListingForm vendor={vendor} listing={listing} mode={mode} close={close} />}
          </Dialog>
          {direct ? (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => call('PATCH', `/listings/${listing.id}`, { isActive: !listing.isActive }), { done: listing.isActive ? `${listing.title} is hidden` : `${listing.title} is open for bookings` })}>
              {listing.isActive ? 'Hide' : 'Show to couples'}
            </Button>
          ) : null}
        </div>
      </div>
      {listing.description ? <p className="mt-2 max-w-prose">{listing.description}</p> : null}

      <div className="mt-5 grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2.5">
        {listing.media.map((m) => (
          <div key={m.id} className="group relative">
            <Cover src={m.url} alt={m.caption ?? ''} category={vendor.category} seed={m.id} sizes="200px" className="aspect-[4/3] rounded-md" />
            {direct ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => call('DELETE', `/listings/media/${m.id}`), { done: 'Photo removed' })}
                className="absolute top-1.5 right-1.5 rounded-full bg-plum-deep/80 p-1.5 text-petal hover:bg-kumkum"
              >
                <Trash2 className="size-4" aria-hidden="true" />
                <span className="sr-only">Remove photo</span>
              </button>
            ) : null}
          </div>
        ))}
        {direct ? (
          <PhotoUpload
            label={listing.media.length ? 'Add photos' : 'Add the first photos'}
            multiple
            onUploaded={async (url) => {
              await call('POST', `/listings/${listing.id}/media`, { url });
              router.refresh();
            }}
          />
        ) : null}
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between gap-4">
          <h4 className="font-display text-lg font-bold">Options couples choose from</h4>
          {direct ? (
            <Dialog title={`Add an option to ${listing.title}`} trigger={(open) => <Button size="sm" variant="outline" onClick={open}>Add option</Button>}>
              {(close) => <GigForm listing={listing} close={close} />}
            </Dialog>
          ) : null}
        </div>
        {listing.gigs.length ? (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {listing.gigs.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                <span className="min-w-40 flex-1">
                  <span className="font-medium">{g.title}</span>
                  {g.isActive ? null : <span className="text-ink-soft"> (hidden)</span>}
                  <span className="block text-sm text-ink-soft">{g.inclusions.join(', ')}</span>
                </span>
                <span className="tabular-nums">{formatPrice(g.price, priceUnit(listing))}</span>
                {direct ? (
                  <span className="flex gap-1">
                    <Dialog title={`Edit ${g.title}`} trigger={(open) => <Button size="sm" variant="ghost" onClick={open}>Edit</Button>}>
                      {(close) => <GigForm listing={listing} gig={g} close={close} />}
                    </Dialog>
                    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => call('PATCH', `/listings/gigs/${g.id}`, { isActive: !g.isActive }), { done: g.isActive ? 'Option hidden' : 'Option shown' })}>
                      {g.isActive ? 'Hide' : 'Show'}
                    </Button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-ink-soft">None yet. Couples book at the price above.</p>
        )}
      </div>
      {direct ? (
        <div className="mt-5 text-right">
          <HoldButton className="h-9 border-0 px-3 text-sm" disabled={pending} onHold={() => run(() => call('DELETE', `/listings/${listing.id}`), { done: `${listing.title} deleted` })}>
            Hold to delete
          </HoldButton>
        </div>
      ) : null}
    </article>
  );
}

export function ListingEditor({ vendor, listings, mode = 'direct' }: { vendor: Vendor; listings: ListingDetail[]; mode?: SaveMode }) {
  const template = CATEGORY_TEMPLATES[vendor.category];
  const add =
    mode === 'direct' ? (
      <Dialog wide title={`Add a ${template.itemNoun}`} trigger={(open) => <Button onClick={open}>Add a {template.itemNoun}</Button>}>
        {(close) => <ListingForm vendor={vendor} mode={mode} close={close} />}
      </Dialog>
    ) : null;
  if (!listings.length) {
    return (
      <Empty title="Nothing to book yet" action={add}>
        Add each {template.itemNoun} on its own. Every one gets its own price, photos and calendar.
      </Empty>
    );
  }
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg">{plural(listings.length, template.itemNoun, template.itemNounPlural)}</p>
        {add}
      </div>
      <div className="space-y-4">
        {listings.map((l) => (
          <ListingPanel key={l.id} vendor={vendor} listing={l} mode={mode} />
        ))}
      </div>
    </div>
  );
}
