import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireEnv } from '../env';
import { hardenCookie } from './cookie-options';

/**
 * Per-request client acting as the signed-in admin (publishable key + the user's session
 * cookie). Every query goes through Row Level Security, so even a bug in an admin action cannot
 * write unless the user is in public.admin_users.
 *
 * The session never reaches browser JavaScript: auth happens only in server actions, and the
 * cookies are forced HttpOnly (see hardenCookie).
 */
export async function userDb(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) store.set(name, value, hardenCookie(options));
        } catch {
          // Called from a Server Component, where cookies are read-only. The middleware refreshes
          // the session on every /admin request, so this is safe to ignore.
        }
      },
    },
  });
}
