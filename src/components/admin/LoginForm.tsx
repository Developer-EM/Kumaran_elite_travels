'use client';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { login, type ActionState } from '@/lib/admin/actions';

export function LoginForm() {
  const [state, action] = useActionState<ActionState, FormData>(login, {});
  return (
    <form key={state.nonce ?? 0} action={action} className="adm-form" style={{ marginTop: 16 }}>
      {state.message ? (
        <div className="adm-flash adm-flash--err" role="alert">
          {state.message}
        </div>
      ) : null}
      <div className="adm-field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" className="adm-input" autoComplete="username" required defaultValue={(state.values?.email as string) ?? ''} />
      </div>
      <div className="adm-field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" className="adm-input" autoComplete="current-password" required maxLength={128} />
      </div>
      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="adm-btn" disabled={pending}>
      {pending ? 'Signing in…' : 'Sign in'}
    </button>
  );
}
