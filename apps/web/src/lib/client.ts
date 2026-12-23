'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useState, useTransition } from 'react';
import { toast } from '@/components/ui/toast';

/** Calls the API through /bff. Throws an Error whose message is ready to show. */
export async function call<T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const raw = body instanceof Blob;
  const res = await fetch(`/bff${path}`, {
    method,
    headers: { 'x-requested-with': 'wedding-web', ...(body === undefined ? {} : { 'Content-Type': raw ? body.type || 'application/octet-stream' : 'application/json' }) },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const details = json?.error?.code === 'validation_failed' ? json.error.details?.[0] : null;
    throw new Error(details ? `${details.path}: ${details.message}` : (json?.error?.message ?? 'That did not work. Try again.'));
  }
  return json?.data as T;
}

interface RunOptions<T> {
  /** Shown once it worked, e.g. "Booking requested". */
  done?: string | ((result: T) => string);
  onDone?: (result: T) => void;
}

/** Runs a change, says how it went, and refreshes the page's data. */
export function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    <T,>(work: () => Promise<T>, { done, onDone }: RunOptions<T> = {}) => {
      setError(null);
      startTransition(async () => {
        try {
          const result = await work();
          if (done) toast.success(typeof done === 'function' ? done(result) : done);
          onDone?.(result);
          router.refresh();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'That did not work. Try again.';
          setError(message);
          toast.error(message);
        }
      });
    },
    [router],
  );
  return { run, pending, error };
}

/** Form fields as trimmed strings; empty ones are left out. */
export function formText(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of new FormData(form)) if (typeof value === 'string' && value.trim()) out[key] = value.trim();
  return out;
}
export const toNumber = (value: string | undefined) => (value === undefined ? undefined : Number(value.replace(/,/g, '')));
