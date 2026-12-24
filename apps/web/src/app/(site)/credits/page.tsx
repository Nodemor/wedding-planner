import type { Metadata } from 'next';
import Image from 'next/image';
import credits from '@/lib/photo-credits.json';

export const metadata: Metadata = { title: 'Photo credits' };

export default function CreditsPage() {
  return (
    <div className="mx-auto max-w-7xl px-5 py-14 lg:px-8 lg:py-20">
      <h1 className="text-title">Photo credits</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-soft">
        These photos come from photographers on Unsplash, under the{' '}
        <a href="https://unsplash.com/license" className="underline decoration-marigold underline-offset-4">
          Unsplash Licence
        </a>
        . They illustrate the site and the example vendors. The people in them have no connection with either.
      </p>
      <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
        {credits.map((c) => (
          <li key={c.name}>
            <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-veil">
              <Image src={`/media/photos/${c.name}.webp`} alt={c.alt} fill sizes="(min-width: 1024px) 240px, 45vw" className="object-cover" />
            </div>
            <a href={c.link} rel="noreferrer" className="mt-1.5 inline-block underline-offset-4 hover:underline">
              {c.by}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
