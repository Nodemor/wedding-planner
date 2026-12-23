'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AREAS, VENDOR_CATEGORY_LABELS, type Vendor, type VendorCategory } from '@wedding/shared';
import { Cover } from '@/components/cover';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { spoken } from '@/lib/format';
import { CATEGORY_TEMPLATES } from '@/lib/templates';
import { FactInputs, readFacts } from './facts';
import { PhotoUpload } from './photo-upload';
import { proposeChanges, type SaveMode } from './save';

/** Opens a new business, or edits one. Agents' edits go to the vendor for approval. */
export function BusinessForm({ vendor, mode = 'direct', categories = [], ownerPhone, afterCreate = '/studio' }: { vendor?: Vendor; mode?: SaveMode; categories?: VendorCategory[]; ownerPhone?: string | null; afterCreate?: string }) {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [category, setCategory] = useState<VendorCategory>(vendor?.category ?? categories[0] ?? 'venue_hotel');
  const template = CATEGORY_TEMPLATES[category];

  const save = (form: HTMLFormElement) => {
    const f = formText(form);
    const website = f.website && !/^https?:\/\//i.test(f.website) ? `https://${f.website}` : f.website;
    const values = {
      businessName: f.businessName,
      area: f.area,
      tagline: f.tagline,
      description: f.description,
      phone: f.phone,
      email: f.email,
      website,
      cancellationPolicy: f.cancellationPolicy,
      attributes: readFacts(template.vendorFacts, f, vendor?.attributes ?? {}),
    };
    if (!vendor) {
      run(() => call<Vendor>('POST', '/vendors', { ...values, category }), { done: 'Business added. Next, add what couples can book', onDone: () => router.push(afterCreate) });
    } else if (mode === 'propose') {
      const { area: _area, ...allowed } = values;
      run(() => proposeChanges(vendor.id, 'vendor', allowed, vendor), { done: 'Sent to the vendor to approve' });
    } else {
      run(() => call('PATCH', `/vendors/${vendor.id}`, { ...values, advancePercent: toNumber(f.advancePercent) }), { done: 'Changes saved' });
    }
  };

  return (
    <form
      className="max-w-3xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        save(e.currentTarget);
      }}
    >
      {vendor ? (
        <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
          <Cover src={vendor.coverImageUrl} category={vendor.category} seed={vendor.id} sizes="600px" className="aspect-[16/8] rounded-lg" />
          <PhotoUpload
            label={vendor.coverImageUrl ? 'Change the main photo' : 'Add a main photo'}
            onUploaded={async (url) => {
              if (mode === 'propose') await proposeChanges(vendor.id, 'vendor', { coverImageUrl: url }, vendor);
              else await call('PATCH', `/vendors/${vendor.id}`, { coverImageUrl: url });
              router.refresh();
            }}
          />
        </div>
      ) : (
        <Field label="What do you do?">
          <Select value={category} onChange={(e) => setCategory(e.target.value as VendorCategory)}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {spoken(VENDOR_CATEGORY_LABELS[c])}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Business name">
          <Input name="businessName" required minLength={2} maxLength={120} defaultValue={vendor?.businessName} />
        </Field>
        {mode === 'propose' ? null : (
          <Field label="Area">
            <Select name="area" defaultValue={vendor?.area ?? 'Matara'}>
              {AREAS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </Select>
          </Field>
        )}
      </div>
      <Field label="One line about you" hint="Shown in search results.">
        <Input name="tagline" maxLength={160} defaultValue={vendor?.tagline ?? ''} />
      </Field>
      <Field label="About the business">
        <Textarea name="description" rows={5} maxLength={4000} defaultValue={vendor?.description ?? ''} />
      </Field>
      <div key={category} className="grid gap-5 sm:grid-cols-2">
        <FactInputs fields={template.vendorFacts} values={vendor?.attributes ?? {}} />
      </div>
      <h2 className="pt-3 font-display text-xl font-bold">For our team, not shown to couples</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Phone">
          <Input name="phone" type="tel" minLength={7} maxLength={20} defaultValue={vendor?.phone ?? ownerPhone ?? ''} />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" defaultValue={vendor?.email ?? ''} />
        </Field>
        <Field label="Website">
          <Input name="website" inputMode="url" defaultValue={vendor?.website ?? ''} />
        </Field>
        {vendor && mode === 'direct' ? (
          <Field label="Advance (%)" hint="What couples pay to confirm.">
            <Input name="advancePercent" type="number" min={0} max={100} defaultValue={vendor.advancePercent} />
          </Field>
        ) : null}
      </div>
      <Field label="Cancellation policy" hint="Couples see this before they pay. We need it before we can verify you.">
        <Textarea name="cancellationPolicy" rows={3} minLength={20} maxLength={2000} defaultValue={vendor?.cancellationPolicy ?? ''} placeholder="Full refund of the advance up to 90 days before the wedding." />
      </Field>
      {error ? (
        <p role="alert" className="text-kumkum">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? 'Saving' : !vendor ? 'Add business' : mode === 'propose' ? 'Send to the vendor' : 'Save changes'}
      </Button>
    </form>
  );
}
