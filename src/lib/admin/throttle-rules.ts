/**
 * Sign-in lockout rules. Five failures within 15 minutes lock the account (or browser) for 15
 * minutes; every failure after that doubles the wait, up to 4 hours. A success starts afresh.
 */
export const THROTTLE_WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_EMAIL = 5;
/** Per address: higher, because several people can share one. */
export const MAX_FAILURES_PER_IP = 10;
export const MAX_LOCK_MINUTES = 240;
/** How far back failures count. */
export const THROTTLE_MEMORY_HOURS = 24;
/** Failures before the Turnstile check is asked for (when its keys are set). */
export const CAPTCHA_AFTER_FAILURES = 3;

const MINUTE = 60_000;

/** Time (ms) until which further attempts are refused; 0 = not locked. `failures`: their times, in any order. */
export function lockedUntil(failures: number[], max: number): number {
  let level = 0;
  let until = 0;
  let recent: number[] = [];
  for (const t of [...failures].sort((a, b) => a - b)) {
    if (level === 0) {
      recent = [...recent.filter((r) => r > t - THROTTLE_WINDOW_MINUTES * MINUTE), t];
      if (recent.length < max) continue;
    }
    level++;
    until = t + Math.min(THROTTLE_WINDOW_MINUTES * 2 ** (level - 1), MAX_LOCK_MINUTES) * MINUTE;
  }
  return until;
}

/**
 * The visitor's address: the header named in TRUSTED_IP_HEADER when set (one the hosting always
 * overwrites, such as cf-connecting-ip), else the first address in X-Forwarded-For, else
 * X-Real-IP, else "unknown".
 */
export function clientIp(headers: { get(name: string): string | null }): string {
  const trusted = process.env.TRUSTED_IP_HEADER;
  const forwarded = (trusted && headers.get(trusted)) || headers.get('x-forwarded-for');
  return (forwarded?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown').slice(0, 64);
}
