'use client';
import { useActionState, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { login, type LoginState } from '@/lib/admin/auth-actions';
import { Flash, PasswordField, SubmitButton, TextField } from './AuthFields';

/** Email and password; with two-factor authentication, then the code (the password stays in memory). */
export function LoginForm() {
  const [state, action] = useActionState<LoginState, FormData>(login, {});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const needsCode = state.step === 'code';

  // After a refused sign-in: an empty password box, as before.
  useEffect(() => {
    if (state.nonce && state.step !== 'code') {
      setPassword('');
      setCode('');
    }
  }, [state]);

  return (
    <form action={action} className="adm-form" style={{ marginTop: 16 }}>
      <Flash state={state} />
      {needsCode ? (
        <>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="password" value={password} />
          <TextField
            id="code"
            name="code"
            label="Two-factor code"
            autoComplete="one-time-code"
            maxLength={20}
            autoFocus
            value={code}
            onChange={setCode}
            help="The 6-digit code from your authenticator app, or one of your recovery codes."
          />
        </>
      ) : (
        <>
          <TextField id="email" name="email" label="Email" type="email" autoComplete="username" maxLength={254} value={email} onChange={setEmail} />
          <PasswordField id="password" name="password" label="Password" autoComplete="current-password" value={password} onChange={setPassword} />
        </>
      )}
      {state.captcha ? <Turnstile key={state.nonce} siteKey={state.captcha} /> : null}
      <SubmitButton label="Sign in" busyLabel="Signing in…" />
      <p className="adm-muted" style={{ margin: 0 }}>
        <Link href="/admin/forgot-password" prefetch={false}>
          Forgot password?
        </Link>
      </p>
    </form>
  );
}

interface TurnstileApi {
  render(el: HTMLElement, options: { sitekey: string }): string;
  remove(id: string): void;
}
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/** Cloudflare's check; it adds the answer to the form as "cf-turnstile-response". */
function Turnstile({ siteKey }: { siteKey: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;
    let widget: string | undefined;
    const render = () => {
      if (box.current && !widget) widget = api()?.render(box.current, { sitekey: siteKey });
    };
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (api()) render();
    else {
      if (!script) {
        script = document.createElement('script');
        script.src = SCRIPT;
        document.head.append(script);
      }
      script.addEventListener('load', render);
    }
    return () => {
      script?.removeEventListener('load', render);
      if (widget) api()?.remove(widget);
    };
  }, [siteKey]);
  return <div ref={box} />;
}
