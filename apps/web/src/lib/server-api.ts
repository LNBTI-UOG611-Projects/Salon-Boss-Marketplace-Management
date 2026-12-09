import 'server-only';

/**
 * Server-side calls to the NestJS API, used by server components and by the /api gateway.
 * API_URL is a SERVER-ONLY variable (never NEXT_PUBLIC_), so the API's address is never sent to
 * browsers. In production it can be the API's private, internal address.
 */
const API_URL = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api').replace(/\/$/, '');

/** The API base address, for server code only. */
export function apiOrigin(): string {
  return API_URL;
}

export class ServerApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function serverGet<T>(path: string, init?: { revalidate?: number }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init?.revalidate ? { next: { revalidate: init.revalidate } } : { cache: 'no-store' });
  } catch {
    throw new ServerApiError(503, 'The catalogue is temporarily unavailable. Please try again shortly.');
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = Array.isArray(body.message) ? body.message.join(', ') : (body.message ?? message);
    } catch {
      // not JSON
    }
    throw new ServerApiError(res.status, message);
  }
  return res.json() as Promise<T>;
}

/** Copies the given keys from Next.js searchParams into URLSearchParams (first value only, empty values skipped). */
export function pickParams(params: Record<string, string | string[] | undefined>, keys: string[]): URLSearchParams {
  const out = new URLSearchParams();
  for (const k of keys) {
    const v = params[k];
    const value = Array.isArray(v) ? v[0] : v;
    if (value) out.set(k, value.slice(0, 200));
  }
  return out;
}

/** Listing filters kept in the URL. */
export const LISTING_FILTERS = ['q', 'brand', 'price', 'inStock', 'sort'];

/** Builds the /products API path for a listing page: filters + page + page size. */
export function productsPath(filters: URLSearchParams, page: string | null, pageSize = 24): string {
  const qs = new URLSearchParams(filters);
  if (page && /^[0-9]{1,4}$/.test(page)) qs.set('page', page);
  qs.set('pageSize', String(pageSize));
  return `/products?${qs.toString()}`;
}
