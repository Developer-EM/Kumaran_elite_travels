import 'server-only';
import { getAdmin, type AdminSession } from './auth';

/**
 * Guard for admin JSON endpoints (/api/admin/*). These live outside the /admin middleware, so
 * a signed-out caller gets a plain 401 (not a redirect to the login page).
 *   401 — no valid admin session
 *   403 — a write coming from another site (Origin header missing or different)
 */
export async function requireAdminApi(request: Request): Promise<AdminSession | Response> {
  const admin = await getAdmin();
  if (!admin) return json({ ok: false, message: 'Sign in as an administrator.' }, 401);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('origin');
    if (!origin || origin !== new URL(request.url).origin) return json({ ok: false, message: 'Forbidden.' }, 403);
  }
  return admin;
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
