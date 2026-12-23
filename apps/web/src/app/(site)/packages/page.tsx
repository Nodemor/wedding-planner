import type { Metadata } from 'next';
import Link from 'next/link';
import type { Wedding, WeddingPackage } from '@wedding/shared';
import { Liyawela } from '@/components/art/ornaments';
import { PackageCard } from '@/components/packages/package-card';
import { RequestPackage } from '@/components/packages/request-package';
import { Button } from '@/components/ui/button';
import { Empty } from '@/components/ui/status';
import { todayInColombo } from '@/lib/dates';
import { api, getMe } from '@/lib/server/api';

export const metadata: Metadata = { title: 'Packages', description: 'Ready-made wedding packages in Matara, with an agent who confirms every vendor.' };

export default async function PackagesPage() {
  const [packages, me] = await Promise.all([api<WeddingPackage[]>('/packages'), getMe()]);
  const today = todayInColombo();
  const weddings = me?.role === 'customer' ? (await api<Wedding[]>('/weddings')).filter((w) => w.weddingDate >= today && w.status === 'planning') : [];
  const canBook = !me || me.role === 'customer';

  return (
    <div className="mx-auto max-w-7xl px-5 pt-12 pb-24 lg:px-8 lg:pt-16">
      <h1 className="text-title">Wedding packages</h1>
      <p className="mt-2 max-w-2xl text-lg text-ink-soft">
        Vendors who work well together, priced as one. Your agent checks every one of them is free on your date before you pay anything.
      </p>
      <div className="mt-9 grid grid-cols-[repeat(auto-fit,minmax(min(21rem,100%),1fr))] gap-4">
        {packages.map((p) => (
          <div key={p.id} id={p.slug} className="flex scroll-mt-28 [&>*]:flex-1">
            <PackageCard pack={p}>{canBook ? <RequestPackage pack={p} weddings={weddings} guest={!me} today={today} /> : null}</PackageCard>
          </div>
        ))}
      </div>
      {packages.length ? null : <Empty title="No packages right now">Choose vendors one by one instead. Your agent still looks after them all.</Empty>}
      <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-line pt-10">
        <div className="max-w-xl">
          <Liyawela className="max-w-56 text-brass" />
          <h2 className="text-heading mt-4">Prefer to choose each vendor?</h2>
          <p className="text-ink-soft">Build your own plan from any vendor, by the date they are free.</p>
        </div>
        <Button asChild size="lg">
          <Link href="/vendors">Find vendors</Link>
        </Button>
      </div>
    </div>
  );
}
