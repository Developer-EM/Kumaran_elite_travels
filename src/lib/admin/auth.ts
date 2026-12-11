import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { userDb } from '../supabase/server';
import { serviceDb } from '../supabase/service';
import { SESSION_COOKIE, accessClaims, isAllowedEmail, readSessionToken } from './session-token';

export interface AdminSession {
  db: SupabaseClient;
  userId: string;
  email: string;
  user: User;
}

/** The user's working authenticator (2FA), if any. */
export function verifiedFactor(user: User) {
  return user.factors?.find((f) => f.status === 'verified' && f.factor_type === 'totp');
}

/**
 * Returns the signed-in administrator, or null. All of these must hold:
 *   - the signed admin cookie: at most 12 hours old, used within the last 60 minutes,
 *   - a Supabase session that Supabase Auth confirms (getUser, not just the cookie) and that is
 *     the one the admin cookie was made for,
 *   - the two-factor code was entered, when the account has two-factor authentication,
 *   - the email is on the ADMIN_EMAILS allowlist, when there is one,
 *   - a row in admin_users, read through RLS (only returned when is_admin() is true).
 *
 * Runs once per request: the panel layout and the page share the answer (React cache). The
 * Supabase Auth check and the admin_users read go out together; the row only counts when the
 * user check passes, so nothing is trusted before Supabase Auth has confirmed the session.
 */
export const getAdmin = cache(async (): Promise<AdminSession | null> => {
  const token = await readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  if (!token) return null;
  const db = await userDb();
  // getSession first: it refreshes an expired access token, so both requests below use a live one.
  const { data: current } = await db.auth.getSession();
  const claims = accessClaims(current.session?.access_token);
  if (!current.session || claims.session_id !== token.s) return null;
  const [{ data, error }, { data: row }] = await Promise.all([
    db.auth.getUser(),
    db.from('admin_users').select('email').eq('user_id', token.u).maybeSingle(),
  ]);
  if (error || !data.user || data.user.id !== token.u) return null;
  if (verifiedFactor(data.user) && claims.aal !== 'aal2') return null;
  const email = data.user.email ?? '';
  if (!isAllowedEmail(email)) return null;
  if (!row) return null;
  // After a confirmed change of the login email, admin_users follows.
  if (email && row.email !== email) {
    const { error: syncError } = await serviceDb().from('admin_users').update({ email }).eq('user_id', data.user.id);
    if (syncError) console.error('[admin] could not update admin_users.email:', syncError.message);
  }
  return { db, userId: data.user.id, email, user: data.user };
});

/** Guard for every admin page, server action and route handler. Redirects to the login page. */
export async function requireAdmin(): Promise<AdminSession> {
  const admin = await getAdmin();
  if (!admin) redirect('/admin/login');
  return admin;
}
