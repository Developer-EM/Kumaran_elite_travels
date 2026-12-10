'use client';
import { useActionState, useState } from 'react';
import { requestPasswordReset, resetPassword, type FormResult } from '@/lib/admin/auth-actions';
import { Flash, SubmitButton, TextField } from './AuthFields';
import { NewPasswordFields } from './NewPasswordFields';

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormResult, FormData>(requestPasswordReset, {});
  const [email, setEmail] = useState('');
  return (
    <form action={action} className="adm-form" style={{ marginTop: 16 }}>
      <Flash state={state} />
      <TextField id="email" name="email" label="Email" type="email" autoComplete="username" maxLength={254} value={email} onChange={setEmail} error={state.errors?.email} />
      <SubmitButton label="Send reset link" busyLabel="Sending…" />
    </form>
  );
}

export function ResetPasswordForm({ email, needsCode }: { email: string; needsCode: boolean }) {
  const [state, action] = useActionState<FormResult, FormData>(resetPassword, {});
  const [code, setCode] = useState('');
  return (
    <form action={action} className="adm-form" style={{ marginTop: 16 }}>
      <Flash state={state} />
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <NewPasswordFields email={email} errors={state.errors} />
      {needsCode ? (
        <TextField
          id="code"
          name="code"
          label="Two-factor code"
          autoComplete="one-time-code"
          maxLength={20}
          value={code}
          onChange={setCode}
          error={state.errors?.code}
          help="The 6-digit code from your authenticator app, or one of your recovery codes."
        />
      ) : null}
      <SubmitButton label="Save new password" busyLabel="Saving…" />
    </form>
  );
}
