import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { hardenCookie } from './lib/supabase/cookie-options';
import { SESSION_COOKIE, SESSION_MAX_SECONDS, isAllowedEmail, isSameOrigin, nowSeconds, readSessionToken, signToken, tokenCookie, type SessionToken } from './lib/admin/session-token';

/** Admin pages for people who are not signed in. */
const SIGNED_OUT_PAGES = ['/admin/login', '/admin/forgot-password', '/admin/reset-password', '/admin/auth/confirm'];
const NO_STORE = 'private, no-store';

/**
 * Runs for /admin and /api/admin only:
 *   - refuses changes sent from another site (CSRF),
 *   - requires a live admin session (12 h at most, 60 min idle) and keeps it alive while in use,
 *   - refreshes the Supabase session cookie and checks the ADMIN_EMAILS allowlist.
 * This is a first gate only — every admin page, server action and route handler still calls
 * requireAdmin(), and the database enforces admin-only writes through RLS.
 */
export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/\/+$/, '');
  const isApi = path.startsWith('/api/');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && !isSameOrigin(request.headers)) {
    return isApi ? apiError('Forbidden.', 403) : new NextResponse('Forbidden.', { status: 403, headers: { 'Cache-Control': NO_STORE } });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !process.env.SUPABASE_SECRET_KEY) return new NextResponse('Admin is not configured (missing Supabase environment variables).', { status: 503 });

  const session = await readSessionToken(request.cookies.get(SESSION_COOKIE)?.value);

  // The route handlers validate the Supabase session themselves (requireAdminApi).
  if (isApi) {
    if (!session) return apiError('Sign in as an administrator.', 401);
    return keepAlive(NextResponse.next({ request }), session);
  }

  if (SIGNED_OUT_PAGES.includes(path)) {
    const response = NextResponse.next({ request });
    response.headers.set('Cache-Control', NO_STORE);
    return response;
  }

  let response = NextResponse.next({ request });
  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        const previous = response.cookies.getAll();
        response = NextResponse.next({ request });
        for (const c of previous) response.cookies.set(c);
        for (const { name, value, options } of toSet) response.cookies.set(name, value, hardenCookie(options));
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v);
      },
    },
  });

  const hadSession = request.cookies.has(SESSION_COOKIE);
  let unreachable = false;
  if (session) {
    // getClaims refreshes an expired access token, then checks its signature against Supabase's
    // published keys (fetched once, then kept in memory) without a round trip to Supabase Auth.
    // The page itself still asks Supabase Auth (requireAdmin), so a session ended elsewhere is
    // refused there.
    const { data, error } = await db.auth.getClaims();
    unreachable = error?.name === 'AuthRetryableFetchError';
    const claims = data?.claims;
    if (claims?.sub === session.u && isAllowedEmail(claims.email) && claims.session_id === session.s) return keepAlive(response, session);
  }

  // Over time or not allowed: end the Supabase session too, not only the cookies.
  if (hadSession && !unreachable) await db.auth.signOut({ scope: 'local' }).catch(() => undefined);
  const signedOutCookies = response.cookies.getAll();

  // Server actions answer for themselves: requireAdmin() redirects in the form the admin's
  // scripts understand. Without the session cookie it always refuses.
  const isAction = request.method === 'POST' && request.headers.has('next-action');
  if (isAction) {
    request.cookies.delete(SESSION_COOKIE);
    response = NextResponse.next({ request });
  } else {
    const login = request.nextUrl.clone();
    login.pathname = '/admin/login';
    login.search = hadSession ? '?reason=expired' : '';
    response = NextResponse.redirect(login, request.method === 'GET' ? 307 : 303);
  }
  for (const c of signedOutCookies) response.cookies.set(c);
  if (!unreachable) response.cookies.delete(SESSION_COOKIE);
  response.headers.set('Cache-Control', NO_STORE);
  return response;
}

async function keepAlive(response: NextResponse, session: SessionToken): Promise<NextResponse> {
  const now = nowSeconds();
  // At most one new cookie a minute.
  if (now - session.l >= 60) {
    response.cookies.set(SESSION_COOKIE, await signToken(SESSION_COOKIE, { ...session, l: now }), tokenCookie(session.i + SESSION_MAX_SECONDS - now));
  }
  response.headers.set('Cache-Control', NO_STORE);
  return response;
}

function apiError(message: string, status: number): NextResponse {
  return NextResponse.json({ ok: false, message }, { status, headers: { 'Cache-Control': NO_STORE } });
}

export const config = { matcher: ['/admin', '/admin/:path*', '/api/admin/:path*'] };
