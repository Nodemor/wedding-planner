import Link from 'next/link';
import { VENDOR_CATEGORY_LABELS, LAUNCH_VENDOR_CATEGORIES, type SiteMeta } from '@wedding/shared';
import { BetelMark, Moonstone } from '@/components/art/ornaments';
import { DrawOnScroll } from '@/components/motion/draw-on-scroll';
import { APP_NAME } from '@/lib/site';

export function SiteFooter({ meta: { demo, contact } }: { meta: SiteMeta }) {
  return (
    <footer className="overflow-hidden bg-plum-deep text-petal/80">
      <DrawOnScroll className="mx-auto max-w-3xl px-5 pt-16 text-brass" start="top 95%">
        <Moonstone />
      </DrawOnScroll>
      <div className="border-t border-petal/15">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:grid-cols-[1.6fr_1fr_1fr] lg:px-8">
          <div className="max-w-sm">
            <p className="flex items-center gap-2 font-display text-2xl font-bold text-petal">
              <BetelMark className="size-7 text-flame [--betel-vein:#23141e]" />
              {APP_NAME}
            </p>
            <p className="mt-3">Wedding vendors in Matara district, booked by the date they are free, with one agent looking after the whole day.</p>
            {contact.whatsapp || contact.email ? (
              <ul className="mt-4 space-y-1">
                {contact.whatsapp ? (
                  <li>
                    <a href={`https://wa.me/${contact.whatsapp}`} target="_blank" rel="noreferrer" className="inline-block py-0.5 text-petal underline decoration-petal/40 underline-offset-4 hover:decoration-flame">
                      WhatsApp +{contact.whatsapp}
                    </a>
                  </li>
                ) : null}
                {contact.email ? (
                  <li>
                    <a href={`mailto:${contact.email}`} className="inline-block py-0.5 text-petal underline decoration-petal/40 underline-offset-4 hover:decoration-flame">
                      {contact.email}
                    </a>
                  </li>
                ) : null}
              </ul>
            ) : null}
            {demo ? (
              <p className="mt-5 rounded-md border border-petal/20 px-3.5 py-2.5 text-sm">
                This site is running on demo data. The vendors, prices and reviews are examples, not real businesses.
              </p>
            ) : null}
          </div>
          <nav aria-label="Vendors by category">
            <h2 className="font-display text-lg font-bold text-petal">Vendors</h2>
            <ul className="mt-2 space-y-1">
              {LAUNCH_VENDOR_CATEGORIES.map((c) => (
                <li key={c}>
                  <Link href={`/vendors?category=${c}`} className="inline-block py-0.5 hover:text-petal hover:underline">
                    {VENDOR_CATEGORY_LABELS[c].replace('&', 'and')}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Site">
            <h2 className="font-display text-lg font-bold text-petal">Site</h2>
            <ul className="mt-2 space-y-1">
              {[
                ['/packages', 'Packages'],
                ['/#how', 'How booking works'],
                ['/signup', 'Start planning'],
                ['/signup?as=vendor', 'List your business'],
                ['/signin', 'Sign in'],
                ['/credits', 'Photo credits'],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href!} className="inline-block py-0.5 hover:text-petal hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
