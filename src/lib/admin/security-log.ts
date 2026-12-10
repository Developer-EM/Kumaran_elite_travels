import 'server-only';
import { serviceDb } from '../supabase/service';

/**
 * Security log: written to the server log and to public.login_attempts (server-only table) as
 * rows with the key "evt:<type>:<ip>:<email>". Never holds passwords, codes or tokens.
 */
export const SECURITY_EVENTS = {
  login: 'Signed in',
  login_failed: 'Failed sign-in',
  login_locked: 'Sign-in refused (too many attempts)',
  check_failed: 'Wrong password or code on the Account page',
  password_changed: 'Password changed',
  reset_requested: 'Password reset email requested',
  password_reset: 'Password reset by email',
  email_requested: 'Login email change requested',
  mfa_on: 'Two-factor authentication switched on',
  mfa_off: 'Two-factor authentication switched off',
  recovery_used: 'Two-factor recovery code used',
} as const;
export type SecurityEvent = keyof typeof SECURITY_EVENTS;

export async function logSecurityEvent(type: SecurityEvent, email: string, ip: string): Promise<void> {
  const safeIp = ip.replace(/[^0-9a-fA-F.:]/g, '') || 'unknown';
  console.warn('[security]', JSON.stringify({ event: type, email, ip: safeIp }));
  const { error } = await serviceDb()
    .from('login_attempts')
    .insert({ key: `evt:${type}:${safeIp.replaceAll(':', '_')}:${email}`, succeeded: true });
  if (error) console.error('[security] could not store the event:', error.message);
}

export interface SecurityLogEntry {
  id: number;
  at: string;
  label: string;
  email: string;
  ip: string;
}

/** The last 50 events. Only call after requireAdmin(). */
export async function recentSecurityEvents(): Promise<SecurityLogEntry[]> {
  const { data, error } = await serviceDb().from('login_attempts').select('id, key, created_at').like('key', 'evt:%').order('id', { ascending: false }).limit(50);
  if (error) {
    console.error('[security] could not read the log:', error.message);
    return [];
  }
  return data.map((r) => {
    const [, type, ip, ...email] = (r.key as string).split(':');
    return { id: r.id as number, at: r.created_at as string, label: SECURITY_EVENTS[type as SecurityEvent] ?? type, email: email.join(':'), ip: ip.replaceAll('_', ':') };
  });
}
