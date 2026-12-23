'use client';

import { Liyawela } from '@/components/art/ornaments';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-5 py-24 text-center">
      <Liyawela className="max-w-72 text-brass" />
      <h1 className="text-title mt-8">This page could not load</h1>
      <p className="mt-3 text-lg text-ink-soft">The booking service did not answer. Nothing you saved is lost.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline">
          <a href="/">Go to the home page</a>
        </Button>
      </div>
    </main>
  );
}
