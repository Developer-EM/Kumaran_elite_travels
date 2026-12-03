import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { hardenCookie } from './lib/supabase/cookie-options';

/**
 * Runs for /admin only. Refreshes the Supabase session cookie and sends signed-out visitors to
 * the login page. This is a first gate only — every admin page, server action and route handler
 * still calls requireAdmin(), and the database enforces admin-only writes through RLS.
 */
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return new NextResponse('Admin is not configured (missing Supabase environment variables).', { status: 503 });

  const db = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet) response.cookies.set(name, value, hardenCookie(options));
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v);
      },
    },
  });

  const { data } = await db.auth.getUser();
  const isLogin = request.nextUrl.pathname === '/admin/login';
  if (!data.user && !isLogin) {
    const login = request.nextUrl.clone();
    login.pathname = '/admin/login';
    login.search = '';
    return NextResponse.redirect(login);
  }
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
