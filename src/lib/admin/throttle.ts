import 'server-only';
import { serviceDb } from '../supabase/service';
import { THROTTLE_MEMORY_HOURS, lockedUntil } from './throttle-rules';

/**
 * Attempt counting backed by public.login_attempts (server-only table, no RLS policies).
 *
 * An attempt is written down as a failure BEFORE the password is checked, and changed to a
 * success or removed afterwards. Many attempts sent at the same moment therefore see each other
 * and cannot slip past the limit together.
 */
export interface Limit {
  /** What is counted, e.g. "email:owner@example.com" or "ip:203.0.113.7". */
  key: string;
  max: number;
}

export interface Attempt {
  /** Minutes left when locked, otherwise 0. */
  lockedMinutes: number;
  /** Most earlier failures on any of the keys. */
  failures: number;
  /** Correct: clears the counters. */
  succeed(): Promise<void>;
  /** Neither right nor wrong (e.g. the two-factor code is still to come): does not count. */
  discard(): Promise<void>;
}

export async function beginAttempt(limits: Limit[]): Promise<Attempt> {
  const db = serviceDb();
  const { data: rows, error } = await db
    .from('login_attempts')
    .insert(limits.map((l) => ({ key: l.key, succeeded: false })))
    .select('id, key');
  if (error) throw new Error(`Login throttle unavailable: ${error.message}`);
  const ids = rows.map((r) => r.id as number);

  const discard = async () => {
    const { error } = await db.from('login_attempts').delete().in('id', ids);
    if (error) console.error('[admin] could not remove a login attempt:', error.message);
  };
  const succeed = async () => {
    const { error } = await db.from('login_attempts').update({ succeeded: true }).in('id', ids);
    if (error) console.error('[admin] could not record a login:', error.message);
  };

  const since = new Date(Date.now() - THROTTLE_MEMORY_HOURS * 3_600_000).toISOString();
  const earlier = await Promise.all(
    limits.map(async (l) => {
      const own = rows.find((r) => r.key === l.key)!.id as number;
      const { data, error } = await db
        .from('login_attempts')
        .select('succeeded, created_at')
        .eq('key', l.key)
        .lt('id', own)
        .gte('created_at', since)
        .order('id', { ascending: false })
        .limit(100);
      if (error) throw new Error(`Login throttle unavailable: ${error.message}`);
      const lastSuccess = data.findIndex((r) => r.succeeded);
      const failures = (lastSuccess < 0 ? data : data.slice(0, lastSuccess)).map((r) => Date.parse(r.created_at as string));
      return { until: lockedUntil(failures, l.max), failures: failures.length };
    }),
  );
  const left = Math.max(...earlier.map((e) => e.until)) - Date.now();
  const lockedMinutes = left > 0 ? Math.ceil(left / 60_000) : 0;
  // A refused attempt is not checked, so it does not lengthen the lock either.
  if (lockedMinutes) await discard();
  return { lockedMinutes, failures: Math.max(...earlier.map((e) => e.failures)), succeed, discard };
}

/** Unlocks a key, e.g. the account after its password was reset by email. */
export async function clearFailures(key: string): Promise<void> {
  const { error } = await serviceDb().from('login_attempts').insert({ key, succeeded: true });
  if (error) console.error('[admin] could not clear login attempts:', error.message);
}

/** True when `key` was used `max` times within the last `minutes`; otherwise counts this use. */
export async function isOverLimit(key: string, max: number, minutes: number): Promise<boolean> {
  const db = serviceDb();
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { error: insertError } = await db.from('login_attempts').insert({ key, succeeded: false });
  const { count, error } = await db.from('login_attempts').select('id', { count: 'exact', head: true }).eq('key', key).gte('created_at', since);
  if (insertError || error) throw new Error(`Rate limit unavailable: ${(insertError ?? error)!.message}`);
  return (count ?? 0) > max;
}

/** Attempts and log entries older than 90 days are not kept. */
export async function removeOldAttempts(): Promise<void> {
  const before = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const { error } = await serviceDb().from('login_attempts').delete().lt('created_at', before);
  if (error) console.error('[admin] could not remove old login attempts:', error.message);
}
