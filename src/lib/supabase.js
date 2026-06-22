import { createClient } from '@supabase/supabase-js';

// Server-only Supabase client. It uses the SERVICE ROLE key, which bypasses
// Row Level Security, so it MUST NEVER reach the browser. This module is only
// ever imported by server route handlers (files under src/app/api/**).
//
// The client is created lazily (first use) so that importing this file during
// `next build` does not crash when env vars are momentarily unset.

let client = null;

export function getSupabase() {
  if (typeof window !== 'undefined') {
    throw new Error('The Supabase service-role client must never be used in the browser.');
  }
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Add them to .env.local (local) or the Vercel project settings (production).'
    );
  }

  client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
