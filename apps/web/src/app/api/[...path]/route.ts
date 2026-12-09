import 'server-only';
import type { NextRequest } from 'next/server';
import { apiOrigin } from '@/lib/server-api';

/**
 * Same-origin gateway to the NestJS API.
 *
 * The browser only ever calls `/api/...` on this website. The real API address lives in the
 * server-only API_URL variable, so it never appears in page source, scripts or network requests,
 * and the API itself can stay on a private network.
 *
 * The gateway adds nothing and decides nothing: the API still checks the access token and the
 * user's permissions on every request.
 */
export const dynamic = 'force-dynamic';

/** Request headers passed on to the API. Cookies and host details stay here. */
const FORWARD_REQUEST = ['authorization', 'content-type', 'accept', 'accept-language', 'user-agent'];
/** Response headers passed back to the browser. */
const FORWARD_RESPONSE = ['content-type', 'content-disposition', 'cache-control', 'x-content-type-options', 'retry-after'];
/** Uploads go straight to storage, so API requests are small. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 25_000;

async function forward(request: NextRequest, context: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await context.params;
  // Only plain path segments: no "..", no encoded slashes, nothing that could reach another host.
  if (path.some((p) => p === '..' || p === '.' || p.includes('/') || p.includes('\\'))) {
    return Response.json({ message: 'Not found' }, { status: 404 });
  }
  const target = `${apiOrigin()}/${path.map(encodeURIComponent).join('/')}${request.nextUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // The API limits requests per visitor, so pass on who the visitor is.
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip');
  if (visitor) headers.set('x-forwarded-for', visitor);

  let body: ArrayBuffer | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (declared > MAX_BODY_BYTES) return Response.json({ message: 'This request is too large' }, { status: 413 });
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > MAX_BODY_BYTES) return Response.json({ message: 'This request is too large' }, { status: 413 });
    body = bytes;
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, { method: request.method, headers, body, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    return Response.json({ message: 'Cannot reach BOSSONE.LK right now. Please try again in a moment.' }, { status: 502 });
  }

  const out = new Headers();
  for (const name of FORWARD_RESPONSE) {
    const value = upstream.headers.get(name);
    if (value) out.set(name, value);
  }
  if (!out.has('cache-control')) out.set('cache-control', 'no-store');
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE };
