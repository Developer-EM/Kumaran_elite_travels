import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireEnv } from '../env';

/**
 * Read-only client for public pages. Uses the publishable key, so Row Level Security limits it
 * to published content — the public site never holds a key that can write.
 */
let client: SupabaseClient | null = null;

export function publicDb(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}
