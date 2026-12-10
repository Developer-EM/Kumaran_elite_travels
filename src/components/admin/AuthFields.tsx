'use client';
import { useState } from 'react';
import { useFormStatus } from 'react-dom';

interface FieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  help?: string;
  autoComplete: string;
  type?: 'text' | 'email';
  inputMode?: 'text' | 'numeric' | 'email';
  maxLength?: number;
  autoFocus?: boolean;
}

/** Label, input, help and error, tied together for screen readers. */
export function TextField({ id, label, value, onChange, error, help, type = 'text', ...input }: FieldProps) {
  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} className="adm-input" required value={value} onChange={(e) => onChange(e.target.value)} {...describe(id, error, help)} {...input} />
      <Notes id={id} error={error} help={help} />
    </div>
  );
}

export function PasswordField({ id, label, value, onChange, error, help, children, ...input }: Omit<FieldProps, 'type' | 'inputMode'> & { children?: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="adm-field">
      <label htmlFor={id}>{label}</label>
      <div className="adm-password">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="adm-input"
          required
          maxLength={128}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...describe(id, error, help)}
          {...input}
        />
        <button type="button" className="adm-password-toggle" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-controls={id} onClick={() => setVisible(!visible)}>
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      <Notes id={id} error={error} help={help} />
      {children}
    </div>
  );
}

function describe(id: string, error?: string, help?: string) {
  const ids = [error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(' ');
  return { 'aria-invalid': error ? true : undefined, 'aria-describedby': ids || undefined };
}

function Notes({ id, error, help }: { id: string; error?: string; help?: string }) {
  return (
    <>
      {error ? (
        <span className="adm-error" id={`${id}-error`} role="alert">
          {error}
        </span>
      ) : null}
      {help ? (
        <p className="adm-help" id={`${id}-help`}>
          {help}
        </p>
      ) : null}
    </>
  );
}

export function Flash({ state }: { state: { ok?: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <div className={`adm-flash ${state.ok ? 'adm-flash--ok' : 'adm-flash--err'}`} style={{ marginBottom: 0 }} role={state.ok ? 'status' : 'alert'}>
      {state.message}
    </div>
  );
}

/** Submit button: disabled while the form is being sent. */
export function SubmitButton({ label, busyLabel, className = 'adm-btn' }: { label: string; busyLabel: string; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending || undefined}>
      {pending ? busyLabel : label}
    </button>
  );
}
