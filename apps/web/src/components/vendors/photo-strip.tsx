'use client';

import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ListingMedia, VendorCategory } from '@wedding/shared';
import { Cover } from '@/components/cover';

export interface Photo extends ListingMedia {
  listingTitle: string;
}

/** Photos of what can be booked; any of them opens full size with arrow keys and swipes. */
export function PhotoStrip({ photos, category }: { photos: Photo[]; category: VendorCategory }) {
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  const open = at !== null;
  useEffect(() => {
    if (open) box.current?.showModal();
  }, [open]);
  const go = (step: number) => setAt((i) => (i === null ? i : (i + step + photos.length) % photos.length));
  const photo = at === null ? null : photos[at]!;

  return (
    <>
      <ul className="flex snap-x gap-3 overflow-x-auto pb-3 [scrollbar-width:thin]">
        {photos.map((p, i) => (
          <li key={p.id} className="w-64 shrink-0 snap-start sm:w-80">
            <button type="button" onClick={() => setAt(i)} className="block w-full text-left">
              <Cover src={p.url} alt={p.caption ?? p.listingTitle} category={category} seed={p.id} sizes="320px" className="aspect-[4/3] rounded-md" />
              <span className="mt-1.5 block text-ink-soft">{p.caption ?? p.listingTitle}</span>
            </button>
          </li>
        ))}
      </ul>
      {photo ? (
        <dialog
          ref={box}
          aria-label="Photo"
          onClose={() => setAt(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') go(1);
            if (e.key === 'ArrowLeft') go(-1);
          }}
          className="m-0 h-dvh max-h-none w-screen max-w-none bg-plum-deep/95 text-petal"
        >
          <motion.figure
            key={photo.id}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            drag="x"
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 80) go(info.offset.x < 0 ? 1 : -1);
            }}
            className="flex h-full flex-col items-center justify-center p-5 sm:p-16"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={photo.caption ?? photo.listingTitle} draggable={false} className="max-h-[80dvh] max-w-full rounded-md object-contain" />
            <figcaption className="mt-3">{photo.caption ?? photo.listingTitle}</figcaption>
          </motion.figure>
          <button type="button" onClick={() => box.current?.close()} className="absolute top-4 right-4 rounded-full bg-plum p-3 hover:bg-petal/20">
            <X className="size-5" aria-hidden="true" />
            <span className="sr-only">Close photo</span>
          </button>
          {photos.length > 1 ? (
            <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
              <button type="button" onClick={() => go(-1)} className="rounded-full bg-plum p-3 hover:bg-petal/20">
                <ChevronLeft className="size-5" aria-hidden="true" />
                <span className="sr-only">Previous photo</span>
              </button>
              <button type="button" onClick={() => go(1)} className="rounded-full bg-plum p-3 hover:bg-petal/20">
                <ChevronRight className="size-5" aria-hidden="true" />
                <span className="sr-only">Next photo</span>
              </button>
            </div>
          ) : null}
        </dialog>
      ) : null}
    </>
  );
}
