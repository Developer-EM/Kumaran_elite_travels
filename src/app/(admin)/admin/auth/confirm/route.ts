import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { userDb } from '@/lib/supabase/server';
import { credentialClient, isAdminUser } from '@/lib/admin/credentials';
import { RECOVERY_COOKIE, RECOVERY_MAX_SECONDS, SESSION_COOKIE, accessClaims, nowSeconds, signToken, tokenCookie } from '@/lib/admin/session-token';

export const dynamic = 'force-dynamic';

/**
 * Where the links in Supabase's emails lead.
 *   Password reset:  ?code=…  (default email template) or ?token_hash=…&type=recovery. Opens the
 *                    reset page for 15 minutes; it does not sign anyone in to the admin.
 *   Email change:    ?flow=email (already confirmed by Supabase) or ?token_hash=…&type=email_change.
 * Redirects straight away, so no code stays in the address bar.
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  // Relative, so the browser stays on the address it used.
  const go = (location: string) => new NextResponse(null, { status: 303, headers: { Location: location, 'Cache-Control': 'private, no-store' } });
  const code = q.get('code');
  const tokenHash = q.get('token_hash');

  if (q.get('flow') === 'email' || q.get('type') === 'email_change') {
    let failed = q.has('error') || q.has('error_code');
    if (tokenHash) {
      const client = credentialClient();
      const { data, error } = await client.auth.verifyOtp({ type: 'email_change', token_hash: tokenHash });
      failed = Boolean(error);
      if (data.session) await client.auth.signOut({ scope: 'local' });
    }
    return go(`/admin/account?email=${failed ? 'failed' : 'confirmed'}`);
  }

  if (!tokenHash && !code) return go('/admin/forgot-password?reason=link');
  const db = await userDb();
  const { data, error } = tokenHash ? await db.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash }) : await db.auth.exchangeCodeForSession(code!);
  const s = accessClaims(data.session?.access_token).session_id;
  if (error || !data.user || !s) return go('/admin/forgot-password?reason=link');
  if (!(await isAdminUser(data.user))) {
    await db.auth.signOut({ scope: 'local' });
    return go('/admin/forgot-password?reason=link');
  }
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.set(RECOVERY_COOKIE, await signToken(RECOVERY_COOKIE, { u: data.user.id, s, i: nowSeconds() }), tokenCookie(RECOVERY_MAX_SECONDS));
  return go('/admin/reset-password');
}
