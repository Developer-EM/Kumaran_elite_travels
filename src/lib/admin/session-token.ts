/**
 * Signed admin cookies and the rules they carry. Runs in the middleware (edge) and on the server,
 * so it uses Web Crypto only and no Node or Next imports.
 *
 *   ket_admin     the admin session: which Supabase session it belongs to, when it began and when
 *                 it was last used. Without it a Supabase session alone does not open the admin.
 *   ket_device    set after a full sign-in: this browser has its own failure counter, so strangers
 *                 guessing passwords cannot lock the owner out of it.
 *   ket_recovery  set by the link in a "Forgot password" email: allows the reset page only.
 */
export const SESSION_COOKIE = 'ket_admin';
export const DEVICE_COOKIE = 'ket_device';
export const RECOVERY_COOKIE = 'ket_recovery';

export const SESSION_MAX_SECONDS = 12 * 60 * 60;
export const SESSION_IDLE_SECONDS = 60 * 60;
export const DEVICE_MAX_SECONDS = 180 * 24 * 60 * 60;
export const RECOVERY_MAX_SECONDS = 15 * 60;

export interface SessionToken {
  /** Supabase user id and session id. */
  u: string;
  s: string;
  /** Signed in at / last used at (Unix seconds). */
  i: number;
  l: number;
}
export interface DeviceToken {
  /** Keyed hash of the email that signed in, and this browser's own id. */
  e: string;
  d: string;
  i: number;
}
export interface RecoveryToken {
  u: string;
  s: string;
  i: number;
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);

const enc = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

/** The signing key comes from the server-only Supabase key, so there is no extra secret to set. */
async function hmacKey(): Promise<CryptoKey> {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error('Missing required environment variable SUPABASE_SECRET_KEY (see .env.example)');
  return crypto.subtle.importKey('raw', enc.encode(`ket-admin-v1:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** Keyed hash, for values that are stored but must not be readable (2FA recovery codes). */
export async function keyedHash(purpose: string, value: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(`${purpose}:${value}`)));
  return toBase64Url(sig.slice(0, 16));
}

/** `purpose` is the cookie's name: a token made for one cookie is not valid in another. */
export async function signToken(purpose: string, payload: object): Promise<string> {
  const body = toBase64Url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(), enc.encode(`${purpose}.${body}`));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

async function readToken<T>(purpose: string, token: string | undefined): Promise<T | null> {
  const [body, sig, extra] = (token ?? '').split('.');
  if (!body || !sig || extra !== undefined) return null;
  const key = await hmacKey();
  try {
    if (!(await crypto.subtle.verify('HMAC', key, fromBase64Url(sig), enc.encode(`${purpose}.${body}`)))) return null;
    return JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as T;
  } catch {
    return null; // not base64 or not JSON
  }
}

/** Within 12 hours of signing in, and used within the last 60 minutes. */
export function isSessionFresh(t: SessionToken, now = nowSeconds()): boolean {
  return now - t.i < SESSION_MAX_SECONDS && now - t.l < SESSION_IDLE_SECONDS;
}

export async function readSessionToken(token: string | undefined, now = nowSeconds()): Promise<SessionToken | null> {
  const t = await readToken<SessionToken>(SESSION_COOKIE, token);
  return t && isSessionFresh(t, now) ? t : null;
}
export async function readDeviceToken(token: string | undefined, now = nowSeconds()): Promise<DeviceToken | null> {
  const t = await readToken<DeviceToken>(DEVICE_COOKIE, token);
  return t && now - t.i < DEVICE_MAX_SECONDS ? t : null;
}
export async function readRecoveryToken(token: string | undefined, now = nowSeconds()): Promise<RecoveryToken | null> {
  const t = await readToken<RecoveryToken>(RECOVERY_COOKIE, token);
  return t && now - t.i < RECOVERY_MAX_SECONDS ? t : null;
}

/** Cookie attributes for the tokens above. Lax, not Strict: links in emails must reach the admin. */
export function tokenCookie(maxAge: number) {
  return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge } as const;
}

/** Claims of a Supabase access token. Only for a token that getUser() has just validated. */
export function accessClaims(accessToken: string | undefined): { session_id?: string; aal?: string } {
  try {
    return JSON.parse(new TextDecoder().decode(fromBase64Url((accessToken ?? '').split('.')[1])));
  } catch {
    return {};
  }
}

/**
 * ADMIN_EMAILS: comma-separated addresses allowed into the admin, on top of the admin_users
 * table. Not set = admin_users alone decides.
 */
export function isAllowedEmail(email: string | undefined | null, list = process.env.ADMIN_EMAILS): boolean {
  const allowed = (list ?? '').split(/[\s,;]+/).filter(Boolean).map((e) => e.toLowerCase());
  return allowed.length === 0 || (Boolean(email) && allowed.includes(email!.toLowerCase()));
}

/**
 * CSRF check for requests that change something: the Origin header (browsers always send it on
 * these, and page scripts cannot set it) must name the host the request was sent to.
 */
export function isSameOrigin(headers: { get(name: string): string | null }): boolean {
  const origin = headers.get('origin');
  const host = headers.get('x-forwarded-host')?.split(',')[0].trim() || headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host.toLowerCase();
  } catch {
    return false; // "null" (sandboxed page)
  }
}
