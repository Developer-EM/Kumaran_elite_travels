'use client';
import { useState } from 'react';
import { MIN_PASSWORD, passwordProblem, passwordStrength } from '@/lib/validators/password-policy';
import { PasswordField } from './AuthFields';

const LABELS = ['Not accepted yet', 'Fair', 'Good', 'Strong'];

/** "New password" with a strength meter, and "Confirm new password". The server checks both again. */
export function NewPasswordFields({ email, errors }: { email: string; errors?: Record<string, string> }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const strength = passwordStrength(password, email);
  const problem = password ? passwordProblem(password, { email }) : null;
  return (
    <>
      <PasswordField
        id="new-password"
        name="password"
        label="New password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={errors?.password}
        help={`At least ${MIN_PASSWORD} characters. A few unrelated words are easy to remember and hard to guess.`}
      >
        <div className="adm-strength" data-level={password ? strength : undefined}>
          <span className="adm-strength-bar" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="adm-help" aria-live="polite">
            {password ? `Strength: ${LABELS[strength]}${problem ? `. ${problem}` : ''}` : 'Strength'}
          </span>
        </div>
      </PasswordField>
      <PasswordField id="confirm-password" name="confirm" label="Confirm new password" autoComplete="new-password" value={confirm} onChange={setConfirm} error={errors?.confirm} />
    </>
  );
}
