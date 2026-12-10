import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireEnv } from '../env';

/**
 * Secret-key client. BYPASSES Row Level Security — server-only (the 'server-only' import makes
 * any client-bundle import a build error). Used for what must work
 * before anyone is signed in (login throttling, the admin check, website enquiries), the security
 * log and two-factor recovery codes.
 */
let client: SupabaseClient | null = null;

export function serviceDb(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('SUPABASE_SECRET_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
