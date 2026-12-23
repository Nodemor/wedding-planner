'use client';

import { ImagePlus } from 'lucide-react';
import { useId, useState } from 'react';
import { call } from '@/lib/client';
import { cn } from '@/lib/utils';

const LIMIT = 8 * 1024 * 1024;

/** Shrinks big phone photos in the browser first, so uploads work on slow connections. */
async function prepare(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!image) return file;
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  if (scale === 1 && file.size < 1_500_000) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return (await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86))) ?? file;
}

/** Uploads photos and hands back their addresses, one call each. */
export function PhotoUpload({ label, multiple, onUploaded, className }: { label: string; multiple?: boolean; onUploaded: (url: string) => Promise<unknown>; className?: string }) {
  const id = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = async (files: File[]) => {
    setError(null);
    for (const [i, file] of files.entries()) {
      setBusy(files.length > 1 ? `Uploading ${i + 1} of ${files.length}` : 'Uploading');
      try {
        const blob = await prepare(file);
        if (blob.size > LIMIT) throw new Error(`${file.name} is over 8 MB. Choose a smaller photo.`);
        const { url } = await call<{ url: string }>('POST', '/uploads', blob);
        await onUploaded(url);
      } catch (err) {
        setError((err as Error).message);
        break;
      }
    }
    setBusy(null);
  };
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className={cn('flex h-full min-h-28 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed border-mauve px-4 py-3 text-center hover:border-ink/50 has-focus-visible:outline-2 has-focus-visible:outline-marigold', busy && 'pointer-events-none opacity-60')}
      >
        <ImagePlus className="size-6 text-brass" aria-hidden="true" />
        <span aria-live="polite">{busy ?? label}</span>
        <input
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          multiple={multiple}
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (files.length) void upload(files);
          }}
        />
      </label>
      {error ? (
        <p role="alert" className="mt-1.5 text-sm text-kumkum">
          {error}
        </p>
      ) : null}
    </div>
  );
}
