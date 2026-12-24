import Image from 'next/image';
import Link from 'next/link';
import type { CategoryInfo, WeddingPackage } from '@wedding/shared';
import { Liyawela } from '@/components/art/ornaments';
import { CategoryGallery } from '@/components/home/category-gallery';
import { DateDesk } from '@/components/home/date-desk';
import { Hero } from '@/components/home/hero';
import { HowItWorks } from '@/components/home/how-it-works';
import { Invitation } from '@/components/home/invitation';
import { DrawOnScroll } from '@/components/motion/draw-on-scroll';
import { PackageCard } from '@/components/packages/package-card';
import { Button } from '@/components/ui/button';
import { todayInColombo } from '@/lib/dates';
import { api, getMe } from '@/lib/server/api';

export default async function HomePage() {
  const [categories, packages, me] = await Promise.all([api<CategoryInfo[]>('/catalog/categories'), api<WeddingPackage[]>('/packages'), getMe()]);
  const open = categories.filter((c) => c.isOpen);
  const today = todayInColombo();

  return (
    <>
      <Hero />
      <div className="relative isolate">
        <Image src="/media/dusk.webp" alt="" fill sizes="100vw" className="-z-10 object-cover object-[45%_50%]" />
        <DateDesk today={today} categories={open} />
      </div>

      <section aria-labelledby="categories-title" className="mx-auto max-w-7xl px-5 pt-24 lg:px-8 lg:pt-32">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pb-8">
          <h2 id="categories-title" className="text-title max-w-[20ch]">
            Everyone the day needs, from the astrologer to the drummers
          </h2>
          <Button asChild variant="link">
            <Link href="/vendors">See all vendors</Link>
          </Button>
        </div>
        <CategoryGallery categories={open} />
      </section>

      <HowItWorks />

      {packages.length ? (
        <section aria-labelledby="packages-title" className="bg-veil">
          <div className="mx-auto max-w-7xl px-5 py-24 lg:px-8 lg:py-28">
            <DrawOnScroll className="mb-8 max-w-80 text-brass">
              <Liyawela />
            </DrawOnScroll>
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 pb-8">
              <h2 id="packages-title" className="text-title max-w-[18ch]">
                Or let one package cover the lot
              </h2>
              <Button asChild variant="link">
                <Link href="/packages">Compare packages</Link>
              </Button>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-4">
              {packages.slice(0, 3).map((p) => (
                <PackageCard key={p.id} pack={p}>
                  <Button asChild variant="flame" className="mt-4">
                    <Link href={`/packages#${p.slug}`}>See {p.title}</Link>
                  </Button>
                </PackageCard>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <Invitation today={today} signedIn={!!me} />

      <section aria-labelledby="vendors-title" className="grid lg:grid-cols-2">
        <div className="relative min-h-80">
          <Image src="/media/photos/sea-arch.webp" alt="A decorator dressing a flower arch by the sea" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
        </div>
        <div className="px-5 py-20 lg:px-16 lg:py-28">
          <h2 id="vendors-title" className="text-title max-w-[16ch]">
            Do you work at weddings in Matara?
          </h2>
          <p className="mt-4 max-w-lg text-lg text-ink-soft">
            Keep one calendar, answer requests in a tap, and let the platform team build your portfolio if you would rather be setting up a hall.
          </p>
          <Button asChild size="lg" className="mt-7">
            <Link href="/signup?as=vendor">List your business</Link>
          </Button>
        </div>
      </section>
    </>
  );
}
