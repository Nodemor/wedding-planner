import { API_URL } from '@/lib/server/session';

/** Vendor photos uploaded through the studio or the admin. The API stores them. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (!/^[\w-]+\.(jpg|png|webp|avif)$/.test(file)) return new Response('Not found', { status: 404 });
  const res = await fetch(`${API_URL}/media/${file}`).catch(() => null);
  if (!res?.ok) return new Response('Not found', { status: 404 });
  return new Response(res.body, {
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
