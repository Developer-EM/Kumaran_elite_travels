import type { CookieOptions } from '@supabase/ssr';

/** Auth cookies: unreadable from page scripts, same-site only, HTTPS-only in production. */
export function hardenCookie(options: CookieOptions): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}
