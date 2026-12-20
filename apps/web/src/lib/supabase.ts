import { createBrowserClient } from '@supabase/ssr';

/** Supabase client for the browser. Uses only the public anon/publishable key. */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Supabase's current client-side key is called a publishable key.
  // Keep the anon fallback for projects still using the legacy key name.
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local');
  }
  return createBrowserClient(url, key);
}
