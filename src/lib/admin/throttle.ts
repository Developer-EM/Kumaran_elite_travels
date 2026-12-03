import 'server-only';
import { serviceDb } from '../supabase/service';
import { throttleDecision, THROTTLE_WINDOW_MINUTES } from './throttle-rules';

/**
 * Login throttling backed by public.login_attempts (server-only table, no RLS policies).
 * Checked before Supabase Auth is called, so a locked-out caller cannot keep guessing.
 */
export async function isLoginBlocked(ip: string, email: string): Promise<boolean> {
  const since = new Date(Date.now() - THROTTLE_WINDOW_MINUTES * 60_000).toISOString();
  const db = serviceDb();
  const count = async (key: string) => {
    const { count, error } = await db
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('key', key)
      .eq('succeeded', false)
      .gte('created_at', since);
    if (error) throw new Error(`Login throttle unavailable: ${error.message}`);
    return count ?? 0;
  };
  const [ipFailures, emailFailures] = await Promise.all([count(`ip:${ip}`), count(`email:${email}`)]);
  return throttleDecision(ipFailures, emailFailures);
}

export async function recordLoginAttempt(ip: string, email: string, succeeded: boolean): Promise<void> {
  await serviceDb()
    .from('login_attempts')
    .insert([
      { key: `ip:${ip}`, succeeded },
      { key: `email:${email}`, succeeded },
    ]);
}
