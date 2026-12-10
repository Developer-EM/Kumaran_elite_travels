import type { CookieOptions } from '@supabase/ssr';
import { SESSION_MAX_SECONDS } from '../admin/session-token';

/** Auth cookies: unreadable from page scripts, same-site only, HTTPS-only in production, 12 hours at most. */
export function hardenCookie(options: CookieOptions): CookieOptions {
  return {
    ...options,
    // 0 deletes the cookie and stays 0.
    maxAge: Math.min(options.maxAge ?? SESSION_MAX_SECONDS, SESSION_MAX_SECONDS),
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}
