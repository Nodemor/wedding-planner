import { API_URL } from '@/lib/server/session';

/** PayHere reports payments here, server to server. The API checks the signature before it believes anything. */
export async function POST(request: Request) {
  const body = await request.text();
  if (body.length > 20_000) return new Response(null, { status: 413 });
  try {
    const res = await fetch(`${API_URL}/hooks/payhere`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, cache: 'no-store' });
    return new Response(null, { status: res.status });
  } catch {
    // Not a success, so PayHere tries again.
    return new Response(null, { status: 502 });
  }
}
