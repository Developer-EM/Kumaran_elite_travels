'use client';
import { useActionState, useState } from 'react';
import { changeEmail, changePassword, confirmTwoFactor, startTwoFactor, stopTwoFactor, type TwoFactorState } from '@/lib/admin/account-actions';
import type { FormResult } from '@/lib/admin/auth-actions';
import { Flash, PasswordField, SubmitButton, TextField } from './AuthFields';
import { NewPasswordFields } from './NewPasswordFields';

export function ChangeEmailForm() {
  const [state, action] = useActionState<FormResult, FormData>(changeEmail, {});
  return (
    <form action={action} className="adm-form">
      <Flash state={state} />
      {/* Emptied after a success; kept after an error. */}
      <EmailFields key={state.ok ? state.nonce : 'form'} errors={state.errors} />
      <div className="adm-actions adm-actions--static">
        <SubmitButton label="Send confirmation link" busyLabel="Sending…" />
      </div>
    </form>
  );
}

function EmailFields({ errors }: { errors?: Record<string, string> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <>
      <TextField id="new-email" name="new_email" label="New email address" type="email" autoComplete="email" maxLength={254} value={email} onChange={setEmail} error={errors?.new_email} />
      <PasswordField id="email-password" name="current_password" label="Current password" autoComplete="current-password" value={password} onChange={setPassword} error={errors?.current_password} />
    </>
  );
}

export function ChangePasswordForm({ email }: { email: string }) {
  const [state, action] = useActionState<FormResult, FormData>(changePassword, {});
  return (
    <form action={action} className="adm-form">
      <Flash state={state} />
      {/* For password managers: which account the new password belongs to. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordFields key={state.ok ? state.nonce : 'form'} email={email} errors={state.errors} />
      <div className="adm-actions adm-actions--static">
        <SubmitButton label="Change password" busyLabel="Saving…" />
      </div>
    </form>
  );
}

function PasswordFields({ email, errors }: { email: string; errors?: Record<string, string> }) {
  const [current, setCurrent] = useState('');
  return (
    <>
      <PasswordField id="current-password" name="current_password" label="Current password" autoComplete="current-password" value={current} onChange={setCurrent} error={errors?.current_password} />
      <NewPasswordFields email={email} errors={errors} />
    </>
  );
}

const STEPS = { start: startTwoFactor, confirm: confirmTwoFactor, stop: stopTwoFactor };

export function TwoFactorForm({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState<TwoFactorState, FormData>((prev, form) => STEPS[form.get('step') as keyof typeof STEPS](prev, form), {});

  if (state.recoveryCodes) {
    return (
      <div className="adm-form">
        <Flash state={state} />
        <div>
          <strong>Save these recovery codes now</strong>
          <p className="adm-help">
            They are shown only once. If you lose your phone, one of them signs you in and switches two-factor authentication off. Keep them somewhere safe, not on the phone itself.
          </p>
          <ul className="adm-codes">
            {state.recoveryCodes.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (state.setup && !enabled) {
    return (
      <form key="confirm" action={action} className="adm-form">
        <Flash state={state} />
        <input type="hidden" name="step" value="confirm" />
        <input type="hidden" name="factor_id" value={state.setup.factorId} />
        <div>
          <p className="adm-help">1. Scan this with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…).</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="adm-qr" src={state.setup.qr} alt="QR code for your authenticator app" width={200} height={200} />
          <p className="adm-help">
            Cannot scan it? Type this key into the app: <code className="adm-key">{state.setup.secret}</code>
          </p>
        </div>
        <CodeField key={state.nonce} error={state.errors?.code} />
        <div className="adm-actions adm-actions--static">
          <SubmitButton label="Switch on" busyLabel="Checking…" />
        </div>
      </form>
    );
  }

  return (
    <form key="password" action={action} className="adm-form">
      <Flash state={state} />
      <input type="hidden" name="step" value={enabled ? 'stop' : 'start'} />
      <TwoFactorPassword key={state.nonce} error={state.errors?.current_password} />
      <div className="adm-actions adm-actions--static">
        {enabled ? (
          <SubmitButton label="Switch off two-factor authentication" busyLabel="Switching off…" className="adm-btn adm-btn--danger" />
        ) : (
          <SubmitButton label="Enable two-factor authentication" busyLabel="Preparing…" />
        )}
      </div>
    </form>
  );
}

function CodeField({ error }: { error?: string }) {
  const [code, setCode] = useState('');
  return (
    <TextField
      id="mfa-code"
      name="code"
      label="2. Enter the 6-digit code the app shows"
      autoComplete="one-time-code"
      inputMode="numeric"
      maxLength={7}
      autoFocus
      value={code}
      onChange={setCode}
      error={error}
    />
  );
}

function TwoFactorPassword({ error }: { error?: string }) {
  const [password, setPassword] = useState('');
  return <PasswordField id="mfa-password" name="current_password" label="Current password" autoComplete="current-password" value={password} onChange={setPassword} error={error} />;
}
