import { cookies } from 'next/headers';
import { API_URL, readSession, SESSION_COOKIE } from '@/lib/server/session';

/**
 * Passes the browser's changes to the Express API with the session cookie's token attached,
 * so tokens never reach page scripts. The API makes every decision about who may do what.
 */
async function forward(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  // Sign-in goes through server actions, which keep the tokens on the server.
  if (path[0] === 'auth' || path.some((p) => p === '..' || p === '.')) return Response.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
  // Cross-site pages can't set a custom header without a CORS preflight, which we never allow.
  if (request.method !== 'GET' && request.headers.get('x-requested-with') !== 'wedding-web') {
    return Response.json({ error: { code: 'forbidden', message: 'Request refused.' } }, { status: 403 });
  }

  const session = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  const headers = new Headers();
  const type = request.headers.get('content-type');
  if (type) headers.set('Content-Type', type);
  if (session) headers.set('Authorization', `Bearer ${session.accessToken}`);

  try {
    const res = await fetch(`${API_URL}/${path.map(encodeURIComponent).join('/')}${new URL(request.url).search}`, {
      method: request.method,
      headers,
      body: request.method === 'GET' ? undefined : await request.arrayBuffer(),
      cache: 'no-store',
    });
    return new Response(res.status === 204 ? null : res.body, {
      status: res.status,
      headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json({ error: { code: 'api_down', message: 'The booking service is not running. Try again in a moment.' } }, { status: 502 });
  }
}

export { forward as DELETE, forward as GET, forward as PATCH, forward as POST, forward as PUT };
