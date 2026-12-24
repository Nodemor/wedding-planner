import Link from 'next/link';
import { connection } from 'next/server';
import { Liyawela } from '@/components/art/ornaments';
import { Button } from '@/components/ui/button';

export default async function NotFound() {
  // Built per request: a prerendered page has no nonce, and the security policy would block its scripts.
  await connection();
  return (
    <main id="main" className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-5 py-24 text-center">
      <Liyawela className="max-w-72 text-brass" />
      <h1 className="text-title mt-8">This page does not exist</h1>
      <p className="mt-3 text-lg text-ink-soft">The link may be old, or the vendor may have left the platform.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/vendors">Find vendors</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Go to the home page</Link>
        </Button>
      </div>
    </main>
  );
}
