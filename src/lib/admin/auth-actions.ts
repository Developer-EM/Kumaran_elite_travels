'use server';
/**
 * Signing in and out, and the "Forgot password" flow: the only admin actions that work without an
 * admin session. The middleware and Next.js both refuse them from another site (CSRF), every one
 * is rate-limited, and answers never tell whether an email address has an account.
 */
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { userDb } from '../supabase/server';
import { passwordProblem } from '../validators/password-policy';
import { verifiedFactor } from './auth';
import {
  EMAIL_FORMAT,
  checkSecondFactor,
  clearSessionCookies,
  credentialClient,
  failureDelay,
  isAdminUser,
  isServiceProblem,
  lockedMessage,
  loginLimits,
  openAdminSession,
  pause,
} from './credentials';
import { logSecurityEvent } from './security-log';
import { RECOVERY_COOKIE, accessClaims, readRecoveryToken } from './session-token';
import { beginAttempt, clearFailures, isOverLimit, removeOldAttempts, type Attempt } from './throttle';
import { CAPTCHA_AFTER_FAILURES, MAX_FAILURES_PER_EMAIL, clientIp } from './throttle-rules';
import { passesTurnstile, turnstileSiteKey } from './turnstile';

export interface LoginState {
  message?: string;
  /** "code": the password was right, the two-factor code is needed. */
  step?: 'code';
  /** Turnstile site key when the check is needed. */
  captcha?: string;
  nonce?: number;
}

const UNAVAILABLE = 'Sign-in is temporarily unavailable. Please try again in a minute.';

export async function login(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const code = String(form.get('code') ?? '').trim().slice(0, 40);
  const nonce = Date.now();
  // Same message for a wrong password, an unknown user, a non-admin user and a malformed email.
  const failed: LoginState = { message: 'Invalid email or password', nonce };
  if (email.length > 254 || !EMAIL_FORMAT.test(email) || !password || password.length > 128) {
    await failureDelay();
    return failed;
  }

  const ip = clientIp(await headers());
  let attempt: Attempt;
  try {
    attempt = await beginAttempt(await loginLimits(email, ip));
  } catch (err) {
    console.error('[admin] login throttle check failed:', err);
    return { message: UNAVAILABLE, nonce };
  }
  if (attempt.lockedMinutes) {
    await logSecurityEvent('login_locked', email, ip);
    return { message: lockedMessage(attempt.lockedMinutes), nonce };
  }
  const siteKey = turnstileSiteKey();
  const captcha = siteKey && attempt.failures >= CAPTCHA_AFTER_FAILURES ? siteKey : undefined;
  if (captcha && !(await passesTurnstile(String(form.get('cf-turnstile-response') ?? '')))) {
    await attempt.discard();
    return { message: 'Please complete the security check, then sign in.', captcha, nonce };
  }
  const captchaNext = siteKey && attempt.failures + 1 >= CAPTCHA_AFTER_FAILURES ? siteKey : undefined;

  try {
    const client = credentialClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error && isServiceProblem(error)) {
      await attempt.discard();
      console.error('[admin] sign-in unavailable:', error.message);
      return { message: UNAVAILABLE, captcha, nonce };
    }
    if (error || !data.user || !(await isAdminUser(data.user))) {
      if (data.session) await client.auth.signOut({ scope: 'local' });
      await logSecurityEvent('login_failed', email, ip);
      await failureDelay();
      return { ...failed, captcha: captchaNext };
    }

    const { data: fresh, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (verifiedFactor(fresh.user)) {
      if (!code) {
        // Not a success yet: that would reset the counter and allow endless guesses at the code.
        await Promise.all([attempt.discard(), client.auth.signOut({ scope: 'local' })]);
        return { step: 'code', captcha, nonce };
      }
      const result = await checkSecondFactor(client, fresh.user, code, ip);
      if (result === 'wrong') {
        await client.auth.signOut({ scope: 'local' });
        await logSecurityEvent('login_failed', email, ip);
        await failureDelay();
        return { step: 'code', message: 'This code is not correct.', captcha: captchaNext, nonce };
      }
      if (result === 'recovered') {
        const again = await client.auth.signInWithPassword({ email, password });
        if (again.error) throw again.error;
      }
    }
    const { data: current } = await client.auth.getSession();
    if (!current.session) throw new Error('no session after sign-in');
    await openAdminSession(current.session, fresh.user);
  } catch (err) {
    await attempt.discard();
    console.error('[admin] sign-in failed:', err instanceof Error ? err.message : err);
    return { message: UNAVAILABLE, captcha, nonce };
  }
  await Promise.all([attempt.succeed(), logSecurityEvent('login', email, ip), removeOldAttempts()]);
  redirect('/admin');
}

export async function logout(): Promise<void> {
  const db = await userDb();
  const { error } = await db.auth.signOut();
  if (error) console.error('[admin] sign-out:', error.message);
  await clearSessionCookies();
  redirect('/admin/login');
}

// ---------------------------------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------------------------------
export interface FormResult {
  ok?: boolean;
  message?: string;
  /** Messages for single inputs, by name. */
  errors?: Record<string, string>;
  nonce?: number;
}

const RESET_RESPONSE_MS = 2500;

export async function requestPasswordReset(_prev: FormResult, form: FormData): Promise<FormResult> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_FORMAT.test(email)) return { errors: { email: 'Enter a valid email address.' }, nonce: Date.now() };
  const ip = clientIp(await headers());
  const [, error] = await Promise.all([
    pause(RESET_RESPONSE_MS + Math.random() * 500),
    sendReset(email, ip).catch((err: unknown) => (err instanceof Error ? err.message : String(err))),
  ]);
  if (error) console.error('[admin] password reset email:', error);
  // Same answer whether or not the address has an account, the limit was reached or sending failed.
  return {
    ok: true,
    message: 'If this address belongs to an administrator, a reset link is on its way. It can take a few minutes; check the spam folder too.',
    nonce: Date.now(),
  };
}

async function sendReset(email: string, ip: string): Promise<string | undefined> {
  const [byEmail, byIp] = await Promise.all([isOverLimit(`reset:${email}`, 3, 60), isOverLimit(`reset-ip:${ip}`, 10, 60)]);
  if (byEmail || byIp) return 'rate limit reached';
  await logSecurityEvent('reset_requested', email, ip);
  const db = await userDb();
  // The site's configured address, never the request's Host header: that one can be forged.
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/admin/auth/confirm` });
  return error?.message;
}

export async function resetPassword(_prev: FormResult, form: FormData): Promise<FormResult> {
  const nonce = Date.now();
  const token = await readRecoveryToken((await cookies()).get(RECOVERY_COOKIE)?.value);
  if (!token) redirect('/admin/forgot-password?reason=link');
  const db = await userDb();
  const { data } = await db.auth.getUser();
  const user = data.user;
  const { data: current } = await db.auth.getSession();
  const sameSession = accessClaims(current.session?.access_token).session_id === token.s;
  if (!user || user.id !== token.u || !sameSession || !(await isAdminUser(user))) redirect('/admin/forgot-password?reason=link');

  const password = String(form.get('password') ?? '');
  const problem = passwordProblem(password, { email: user.email });
  if (problem) return { errors: { password: problem }, nonce };
  if (password !== String(form.get('confirm') ?? '')) return { errors: { confirm: 'The two passwords are not the same.' }, nonce };

  const ip = clientIp(await headers());
  if (verifiedFactor(user)) {
    const code = String(form.get('code') ?? '').trim().slice(0, 40);
    if (!code) return { errors: { code: 'Enter the code from your authenticator app.' }, nonce };
    const attempt = await beginAttempt([{ key: `acct:${user.id}`, max: MAX_FAILURES_PER_EMAIL }]);
    if (attempt.lockedMinutes) return { message: lockedMessage(attempt.lockedMinutes), nonce };
    if ((await checkSecondFactor(db, user, code, ip)) === 'wrong') {
      await logSecurityEvent('check_failed', user.email ?? '', ip);
      await failureDelay();
      return { errors: { code: 'This code is not correct.' }, nonce };
    }
    await attempt.succeed();
  }

  const { error } = await db.auth.updateUser({ password });
  if (error) {
    if (error.code === 'same_password') return { errors: { password: 'The new password must be different from the old one.' }, nonce };
    if (error.code === 'weak_password') return { errors: { password: 'This password is too weak or has appeared in a data leak. Choose another one.' }, nonce };
    console.error('[admin] password reset:', error.code, error.message);
    return { message: 'The password could not be changed. Please try again.', nonce };
  }
  await logSecurityEvent('password_reset', user.email ?? '', ip);
  await clearFailures(`email:${(user.email ?? '').toLowerCase()}`);
  const { error: signOutError } = await db.auth.signOut(); // every session, everywhere
  if (signOutError) console.error('[admin] sign-out after reset:', signOutError.message);
  await clearSessionCookies();
  redirect('/admin/login?reason=reset');
}
