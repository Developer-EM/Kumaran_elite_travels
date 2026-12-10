import 'server-only';

/**
 * Optional Cloudflare Turnstile check on the login page after repeated failures. Off unless both
 * TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set (before the build: the page's
 * Content-Security-Policy allows Cloudflare's script only then).
 */
export function turnstileSiteKey(): string | undefined {
  return process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY || undefined : undefined;
}

export async function passesTurnstile(token: string): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY ?? '', response: token.slice(0, 2048) }),
      signal: AbortSignal.timeout(5000),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch (err) {
    // Cloudflare is down: the attempt limits still apply, and the owner is not locked out.
    console.error('[admin] Turnstile could not be reached:', err instanceof Error ? err.message : err);
    return true;
  }
}
