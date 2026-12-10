import 'server-only';
import { cookies } from 'next/headers';
import { createClient, type AuthError, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { requireEnv } from '../env';
import { userDb } from '../supabase/server';
import { serviceDb } from '../supabase/service';
import { verifiedFactor, type AdminSession } from './auth';
import { logSecurityEvent } from './security-log';
import {
  DEVICE_COOKIE,
  DEVICE_MAX_SECONDS,
  RECOVERY_COOKIE,
  SESSION_COOKIE,
  SESSION_MAX_SECONDS,
  accessClaims,
  isAllowedEmail,
  keyedHash,
  nowSeconds,
  readDeviceToken,
  signToken,
  tokenCookie,
} from './session-token';
import { beginAttempt, type Limit } from './throttle';
import { MAX_FAILURES_PER_EMAIL, MAX_FAILURES_PER_IP } from './throttle-rules';

/** Building blocks of signing in, the password reset and the Account page. */

export const EMAIL_FORMAT = /^[^\s@<>()"',;:\\]+@[^\s@<>()"',;:\\]+\.[^\s@<>()"',;:\\]{2,}$/;

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** After a wrong password: 300–900 ms, so response times say little. */
export const failureDelay = () => pause(300 + Math.random() * 600);

export const lockedMessage = (minutes: number) => `Too many failed attempts. Please wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`;

/** A client of its own for checking a password: it never touches the visitor's cookies. */
export function credentialClient(): SupabaseClient {
  return createClient(requireEnv('NEXT_PUBLIC_SUPABASE_URL'), requireEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Supabase Auth did not answer, or is limiting this server: says nothing about the password. */
export function isServiceProblem(error: AuthError): boolean {
  return error.name === 'AuthRetryableFetchError' || error.status === 429 || (error.status ?? 0) >= 500;
}

/** In admin_users and on the allowlist. Asked with the secret key, as nobody is signed in yet. */
export async function isAdminUser(user: User): Promise<boolean> {
  if (!isAllowedEmail(user.email)) return false;
  const { data, error } = await serviceDb().from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) throw new Error(`admin_users: ${error.message}`);
  return Boolean(data);
}

/**
 * What a sign-in counts against: the account and the address, or, in a browser that has signed in
 * to this account before, that browser alone (so others cannot lock the owner out of it).
 */
export async function loginLimits(email: string, ip: string): Promise<Limit[]> {
  const device = await readDeviceToken((await cookies()).get(DEVICE_COOKIE)?.value);
  if (device && device.e === (await keyedHash('device', email))) return [{ key: `dev:${device.d}`, max: MAX_FAILURES_PER_EMAIL }];
  return [
    { key: `email:${email}`, max: MAX_FAILURES_PER_EMAIL },
    { key: `ip:${ip}`, max: MAX_FAILURES_PER_IP },
  ];
}

/** Puts a checked session into the visitor's cookies: always a new session, the old one is ended. */
export async function openAdminSession(session: Session, user: User): Promise<void> {
  const s = accessClaims(session.access_token).session_id;
  if (!s) throw new Error('The access token has no session id.');
  const store = await cookies();
  const db = await userDb();
  await db.auth.signOut({ scope: 'local' }).catch(() => undefined);
  const { error } = await db.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error) throw error;
  const now = nowSeconds();
  store.set(SESSION_COOKIE, await signToken(SESSION_COOKIE, { u: user.id, s, i: now, l: now }), tokenCookie(SESSION_MAX_SECONDS));
  const e = await keyedHash('device', (user.email ?? '').toLowerCase());
  const known = await readDeviceToken(store.get(DEVICE_COOKIE)?.value);
  store.set(DEVICE_COOKIE, await signToken(DEVICE_COOKIE, { e, d: known?.e === e ? known.d : crypto.randomUUID(), i: now }), tokenCookie(DEVICE_MAX_SECONDS));
  store.delete(RECOVERY_COOKIE);
}

/** Removes every sign-in cookie, also when Supabase could not be reached. */
export async function clearSessionCookies(): Promise<void> {
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith('sb-')) store.delete(name);
  store.delete(SESSION_COOKIE);
  store.delete(RECOVERY_COOKIE);
}

/**
 * Checks the current password of a signed-in admin (rate-limited). Returns the message to show,
 * or null when it is correct.
 */
export async function currentPasswordProblem(admin: AdminSession, password: string, ip: string): Promise<string | null> {
  if (!password) return 'Enter your current password.';
  const attempt = await beginAttempt([{ key: `acct:${admin.userId}`, max: MAX_FAILURES_PER_EMAIL }]);
  if (attempt.lockedMinutes) return lockedMessage(attempt.lockedMinutes);
  const client = credentialClient();
  const { data, error } = await client.auth.signInWithPassword({ email: admin.email, password });
  if (error && isServiceProblem(error)) {
    await attempt.discard();
    return 'The password could not be checked. Please try again in a minute.';
  }
  if (error || data.user?.id !== admin.userId) {
    await logSecurityEvent('check_failed', admin.email, ip);
    await failureDelay();
    return 'The current password is not correct.';
  }
  await Promise.all([attempt.succeed(), client.auth.signOut({ scope: 'local' })]);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Two-factor authentication. Recovery codes are kept as keyed hashes in the user's app_metadata
// (writable with the secret key only).
// ---------------------------------------------------------------------------------------------
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789X'; // 32 entries, no look-alikes
const RECOVERY_CODES = 8;

const hashRecoveryCode = (userId: string, code: string) => keyedHash(`recovery:${userId}`, code.toUpperCase().replace(/[^A-Z0-9]/g, ''));

/** Makes new recovery codes, replacing earlier ones. They are shown once and cannot be read back. */
export async function createRecoveryCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => {
    const letters = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => CODE_LETTERS[b % 32]).join('');
    return letters.match(/.{4}/g)!.join('-');
  });
  const ket_recovery = await Promise.all(codes.map((c) => hashRecoveryCode(userId, c)));
  const { error } = await serviceDb().auth.admin.updateUserById(userId, { app_metadata: { ket_recovery } });
  if (error) throw error;
  return codes;
}

export async function removeRecoveryCodes(userId: string): Promise<void> {
  const { error } = await serviceDb().auth.admin.updateUserById(userId, { app_metadata: { ket_recovery: null } });
  if (error) console.error('[admin] could not remove recovery codes:', error.message);
}

/**
 * Second step for an account with two-factor authentication. `client` holds the session from the
 * first step.
 *   'ok'        the 6-digit code was right; the client's session is now fully verified
 *   'recovered' a recovery code was right; two-factor authentication is now off for the account
 *   'wrong'     neither
 */
export async function checkSecondFactor(client: SupabaseClient, user: User, code: string, ip: string): Promise<'ok' | 'recovered' | 'wrong'> {
  const factor = verifiedFactor(user);
  if (!factor) return 'ok';
  const digits = code.replace(/\s/g, '');
  if (/^\d{6}$/.test(digits)) {
    const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: digits });
    return error ? 'wrong' : 'ok';
  }
  // Read afresh: the codes in a session's token may be older.
  const { data, error } = await serviceDb().auth.admin.getUserById(user.id);
  const hashes: unknown = data?.user?.app_metadata?.ket_recovery;
  if (error || !Array.isArray(hashes) || !hashes.includes(await hashRecoveryCode(user.id, code))) return 'wrong';
  for (const f of user.factors ?? []) {
    const { error: removeError } = await serviceDb().auth.admin.mfa.deleteFactor({ id: f.id, userId: user.id });
    if (removeError) throw removeError;
  }
  await removeRecoveryCodes(user.id);
  await logSecurityEvent('recovery_used', user.email ?? '', ip);
  return 'recovered';
}
