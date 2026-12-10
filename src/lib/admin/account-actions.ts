'use server';
/**
 * The Account page: login email, password and two-factor authentication. Every action calls
 * requireAdmin() and checks the current password (or a code) on the server, rate-limited. The old
 * login keeps working until a change has gone through.
 */
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { passwordProblem } from '../validators/password-policy';
import { requireAdmin, verifiedFactor } from './auth';
import type { FormResult } from './auth-actions';
import { EMAIL_FORMAT, createRecoveryCodes, currentPasswordProblem, failureDelay, lockedMessage, removeRecoveryCodes } from './credentials';
import { logSecurityEvent } from './security-log';
import { isAllowedEmail } from './session-token';
import { beginAttempt } from './throttle';
import { MAX_FAILURES_PER_EMAIL, clientIp } from './throttle-rules';

const ACCOUNT = '/admin/account';

const fieldError = (name: string, message: string): FormResult => ({ errors: { [name]: message }, nonce: Date.now() });
const failure = (message: string): FormResult => ({ message, nonce: Date.now() });

export async function changeEmail(_prev: FormResult, form: FormData): Promise<FormResult> {
  const admin = await requireAdmin();
  const email = String(form.get('new_email') ?? '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_FORMAT.test(email)) return fieldError('new_email', 'Enter a valid email address.');
  if (email === admin.email.toLowerCase()) return fieldError('new_email', 'This is already your login email.');
  if (!isAllowedEmail(email)) {
    return fieldError('new_email', 'This address is not on the ADMIN_EMAILS list. Add it in the hosting settings first, otherwise you could not sign in with it.');
  }

  const ip = clientIp(await headers());
  const wrong = await currentPasswordProblem(admin, String(form.get('current_password') ?? ''), ip);
  if (wrong) return fieldError('current_password', wrong);

  // Supabase emails a link; the address changes only once it is opened.
  const { error } = await admin.db.auth.updateUser({ email }, { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/admin/auth/confirm?flow=email` });
  if (error) {
    if (error.code === 'email_exists') return fieldError('new_email', 'This address is already used by another account.');
    if (error.code === 'email_address_invalid') return fieldError('new_email', 'This address cannot receive email. Check it for typing errors.');
    console.error('[admin] email change:', error.code, error.message);
    return failure(error.status === 429 ? 'Too many emails were sent. Please try again in an hour.' : 'The confirmation email could not be sent. Your login email has not changed.');
  }
  await logSecurityEvent('email_requested', admin.email, ip);
  revalidatePath(ACCOUNT);
  return {
    ok: true,
    message: `We sent a confirmation link to ${email}. Keep signing in with ${admin.email} until it has been confirmed. If a link also arrives at ${admin.email}, open both.`,
    nonce: Date.now(),
  };
}

export async function changePassword(_prev: FormResult, form: FormData): Promise<FormResult> {
  const admin = await requireAdmin();
  const current = String(form.get('current_password') ?? '');
  const password = String(form.get('password') ?? '');
  const problem = passwordProblem(password, { email: admin.email, current });
  if (problem) return fieldError('password', problem);
  if (password !== String(form.get('confirm') ?? '')) return fieldError('confirm', 'The two passwords are not the same.');

  const ip = clientIp(await headers());
  const wrong = await currentPasswordProblem(admin, current, ip);
  if (wrong) return fieldError('current_password', wrong);

  const { error } = await admin.db.auth.updateUser({ password, current_password: current });
  if (error) {
    if (error.code === 'same_password') return fieldError('password', 'The new password must be different from the current one.');
    if (error.code === 'weak_password') return fieldError('password', 'This password is too weak or has appeared in a data leak. Choose another one.');
    console.error('[admin] password change:', error.code, error.message);
    return failure('The password could not be changed. Your current password still works.');
  }
  await logSecurityEvent('password_changed', admin.email, ip);
  const { error: signOutError } = await admin.db.auth.signOut({ scope: 'others' });
  revalidatePath(ACCOUNT);
  if (signOutError) {
    console.error('[admin] sign-out of other sessions:', signOutError.message);
    return { ok: true, message: 'Password changed, but other devices could not be signed out. Use Sign out to end every session.', nonce: Date.now() };
  }
  return { ok: true, message: 'Password changed. Other devices have been signed out.', nonce: Date.now() };
}

// ---------------------------------------------------------------------------------------------
// Two-factor authentication (Supabase MFA, authenticator app)
// ---------------------------------------------------------------------------------------------
export interface TwoFactorState extends FormResult {
  /** Waiting for the first code: what to scan or type into the app. */
  setup?: { factorId: string; qr: string; secret: string };
  /** Shown once, after switching on. */
  recoveryCodes?: string[];
}

export async function startTwoFactor(_prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const admin = await requireAdmin();
  if (verifiedFactor(admin.user)) return failure('Two-factor authentication is already on.');
  const wrong = await currentPasswordProblem(admin, String(form.get('current_password') ?? ''), clientIp(await headers()));
  if (wrong) return fieldError('current_password', wrong);
  // Left over from a set-up that was not finished.
  for (const f of admin.user.factors ?? []) if (f.status === 'unverified') await admin.db.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await admin.db.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${Date.now()}`, issuer: 'Kumaran Elite Travels' });
  if (error) {
    console.error('[admin] 2FA enroll:', error.code, error.message);
    return failure('Two-factor authentication could not be set up. Check that it is enabled in Supabase (see SECURITY-NOTES.md).');
  }
  return { setup: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret }, nonce: Date.now() };
}

export async function confirmTwoFactor(prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const admin = await requireAdmin();
  const { setup } = prev;
  const factorId = String(form.get('factor_id') ?? '');
  const code = String(form.get('code') ?? '').replace(/\s/g, '');
  if (!admin.user.factors?.some((f) => f.id === factorId && f.status === 'unverified')) return failure('This set-up has expired. Please start again.');
  if (!/^\d{6}$/.test(code)) return { ...fieldError('code', 'Enter the 6-digit code from the app.'), setup };
  const attempt = await beginAttempt([{ key: `acct:${admin.userId}`, max: MAX_FAILURES_PER_EMAIL }]);
  if (attempt.lockedMinutes) return { ...failure(lockedMessage(attempt.lockedMinutes)), setup };

  // The codes are saved first: two-factor authentication is never on without a way back in.
  let recoveryCodes: string[];
  try {
    recoveryCodes = await createRecoveryCodes(admin.userId);
  } catch (err) {
    await attempt.discard();
    console.error('[admin] recovery codes:', err instanceof Error ? err.message : err);
    return { ...failure('Two-factor authentication could not be switched on. Please try again.'), setup };
  }
  const { error } = await admin.db.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    await failureDelay();
    return { ...fieldError('code', 'This code is not correct. Check that the time on your phone is set automatically.'), setup };
  }
  await Promise.all([attempt.succeed(), logSecurityEvent('mfa_on', admin.email, clientIp(await headers()))]);
  return { ok: true, message: 'Two-factor authentication is on.', recoveryCodes, nonce: Date.now() };
}

export async function stopTwoFactor(_prev: TwoFactorState, form: FormData): Promise<TwoFactorState> {
  const admin = await requireAdmin();
  const ip = clientIp(await headers());
  const wrong = await currentPasswordProblem(admin, String(form.get('current_password') ?? ''), ip);
  if (wrong) return fieldError('current_password', wrong);
  for (const f of admin.user.factors ?? []) {
    const { error } = await admin.db.auth.mfa.unenroll({ factorId: f.id });
    if (error) {
      console.error('[admin] 2FA unenroll:', error.code, error.message);
      return failure('Two-factor authentication could not be switched off. Please try again.');
    }
  }
  await removeRecoveryCodes(admin.userId);
  await logSecurityEvent('mfa_off', admin.email, ip);
  revalidatePath(ACCOUNT);
  return { ok: true, message: 'Two-factor authentication is off.', nonce: Date.now() };
}
