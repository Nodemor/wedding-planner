'use client';

import { UserRoundSearch } from 'lucide-react';
import { LAUNCH_VENDOR_CATEGORIES, VENDOR_CATEGORY_LABELS, type CustomRequest } from '@wedding/shared';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { CUSTOM_REQUEST_STATUS, Empty, Status } from '@/components/ui/status';
import { call, formText, toNumber, useAction } from '@/lib/client';
import { formatLKR, spoken } from '@/lib/format';

/** People the couple wants who are not on the platform, and how far the agent has got with them. */
export function CustomRequests({ weddingId, requests, viewer }: { weddingId: string; requests: CustomRequest[]; viewer: 'couple' | 'staff' }) {
  const staff = viewer === 'staff';
  const order = { open: 0, arranged: 1, cancelled: 2 };
  const sorted = [...requests].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <section aria-labelledby="custom" className={staff ? '' : 'mt-12'}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 id="custom" className="text-heading">
            {staff ? 'People from outside the site' : 'Someone we do not have yet?'}
          </h2>
          <p className="text-ink-soft">
            {staff
              ? 'Call them, agree a price, then record it here. The couple sees it in their plan straight away.'
              : 'A designer you follow, your cousin’s band, a sound system from your town. Tell your agent and they will bring them into your day.'}
          </p>
        </div>
        <Ask weddingId={weddingId} staff={staff} />
      </div>
      {sorted.length ? (
        <ul className="divide-y divide-line rounded-lg bg-petal px-5 sm:px-6">
          {sorted.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-x-6 gap-y-3 py-5">
              <div className="min-w-56 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-lg font-semibold">{r.title}</h3>
                  <Status entry={staff && r.status === 'open' ? { ...CUSTOM_REQUEST_STATUS.open, label: 'To arrange' } : CUSTOM_REQUEST_STATUS[r.status]} />
                </div>
                {r.details ? <p className="mt-1 max-w-prose">{r.details}</p> : null}
                <p className="mt-1 text-ink-soft">
                  {[r.category ? spoken(VENDOR_CATEGORY_LABELS[r.category]) : null, r.budget !== null ? `${r.category ? 'budget' : 'Budget'} ${formatLKR(r.budget)}` : null].filter(Boolean).join(', ')}
                </p>
                {r.vendorName ? (
                  <p className="mt-3 border-l-2 border-marigold pl-3">
                    <span className="font-medium">{r.vendorName}</span>
                    {r.price !== null ? `, ${formatLKR(r.price)}` : null}
                    {r.vendorPhone ? (
                      <>
                        {', '}
                        <a href={`tel:${r.vendorPhone.replace(/\s/g, '')}`} className="whitespace-nowrap underline underline-offset-4">
                          {r.vendorPhone}
                        </a>
                      </>
                    ) : null}
                    {r.agentNote ? <span className="block text-ink-soft">{r.agentNote}</span> : null}
                  </p>
                ) : r.agentNote ? (
                  <p className="mt-3 text-ink-soft">{r.agentNote}</p>
                ) : null}
              </div>
              {r.status !== 'cancelled' ? (
                <div className="flex flex-wrap gap-2">
                  {staff ? <Arrange request={r} /> : null}
                  {staff || r.status === 'open' ? <Withdraw request={r} staff={staff} /> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : staff ? (
        <Empty title="No custom requests">When the couple asks for someone who is not on the site, it shows up here.</Empty>
      ) : null}
    </section>
  );
}

const Problem = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="text-kumkum">
      {text}
    </p>
  ) : null;

function Ask({ weddingId, staff }: { weddingId: string; staff: boolean }) {
  const { run, pending, error } = useAction();
  return (
    <Dialog
      title="Who are you looking for?"
      trigger={(open) => (
        <Button variant="outline" onClick={open}>
          <UserRoundSearch aria-hidden="true" />
          {staff ? 'Add a request' : 'Ask for someone'}
        </Button>
      )}
    >
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const { budget, ...f } = formText(e.currentTarget);
            run(() => call('POST', `/weddings/${weddingId}/custom-requests`, { ...f, budget: toNumber(budget) }), { done: staff ? 'Request added' : 'Your agent has it', onDone: close });
          }}
        >
          <Field label="Who or what" hint="A name if you have one, or what they do.">
            <Input name="title" required minLength={2} maxLength={120} placeholder="Saree designer from Galle" />
          </Field>
          <Field label="Kind of vendor">
            <Select name="category" defaultValue="">
              <option value="">Something else</option>
              {LAUNCH_VENDOR_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {VENDOR_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Anything that helps us find them" hint="A phone number, a Facebook or Instagram page, a style you like.">
            <Textarea name="details" maxLength={2000} />
          </Field>
          <Field label="Budget in rupees" hint="Optional">
            <Input name="budget" inputMode="numeric" pattern="[0-9,]+" title="Numbers only" />
          </Field>
          <Problem text={error} />
          <Button type="submit" disabled={pending}>
            {pending ? 'Sending' : staff ? 'Add request' : 'Send to my agent'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

function Arrange({ request: r }: { request: CustomRequest }) {
  const { run, pending, error } = useAction();
  const edit = r.status === 'arranged';
  return (
    <Dialog title={edit ? 'Change the arrangement' : `Arrange ${r.title}`} trigger={(open) => <Button size="sm" variant={edit ? 'outline' : 'default'} onClick={open}>{edit ? 'Change' : 'Mark as arranged'}</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(
              () =>
                call('PATCH', `/weddings/custom-requests/${r.id}`, {
                  status: 'arranged',
                  vendorName: f.vendorName,
                  vendorPhone: f.vendorPhone ?? null,
                  price: toNumber(f.price) ?? null,
                  agentNote: f.agentNote ?? null,
                }),
              { done: `${f.vendorName} is in the plan`, onDone: close },
            );
          }}
        >
          <Field label="Who you arranged">
            <Input name="vendorName" required minLength={2} maxLength={120} defaultValue={r.vendorName ?? ''} />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone">
              <Input name="vendorPhone" type="tel" minLength={7} maxLength={20} defaultValue={r.vendorPhone ?? ''} />
            </Field>
            <Field label="Agreed price in rupees">
              <Input name="price" inputMode="numeric" pattern="[0-9,.]+" title="Numbers only" defaultValue={r.price ?? ''} />
            </Field>
          </div>
          <Field label="Note for the couple" hint="Arrival time, what is included, how to pay them.">
            <Textarea name="agentNote" maxLength={1000} defaultValue={r.agentNote ?? ''} />
          </Field>
          <Problem text={error} />
          <Button type="submit" disabled={pending}>
            {pending ? 'Saving' : edit ? 'Save changes' : 'Mark as arranged'}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

function Withdraw({ request: r, staff }: { request: CustomRequest; staff: boolean }) {
  const { run, pending, error } = useAction();
  const verb = staff ? 'Close request' : 'Withdraw';
  return (
    <Dialog title={`${staff ? 'Close' : 'Withdraw'} this request?`} trigger={(open) => <Button size="sm" variant="danger" onClick={open}>{verb}</Button>}>
      {(close) => (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const f = formText(e.currentTarget);
            run(() => call('PATCH', `/weddings/custom-requests/${r.id}`, { status: 'cancelled', ...(staff ? { agentNote: f.agentNote ?? null } : {}) }), { done: staff ? 'Request closed' : 'Request withdrawn', onDone: close });
          }}
        >
          <p>{r.title}</p>
          {staff ? (
            <Field label="Tell the couple why" hint="They see this in their plan.">
              <Input name="agentNote" maxLength={300} defaultValue={r.agentNote ?? ''} />
            </Field>
          ) : null}
          <Problem text={error} />
          <Button type="submit" variant="danger" disabled={pending}>
            {pending ? 'Working' : verb}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
