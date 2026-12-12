import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const hasServiceRole = () => Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);

/**
 * Server-side client. Uses the service-role key when configured (required once row-level security
 * is locked down, see supabase/migrations). Falls back to the anon key so the app keeps working
 * on a database that has not been hardened yet.
 */
export function getServerClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and a Supabase key.');
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
