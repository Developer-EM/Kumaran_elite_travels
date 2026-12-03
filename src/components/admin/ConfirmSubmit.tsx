'use client';
import { useFormStatus } from 'react-dom';

/** Submit button that asks for confirmation first (used for deletes). */
export function ConfirmSubmit({ message, children, className = 'adm-btn adm-btn--danger adm-btn--sm' }: { message: string; children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {pending ? 'Working…' : children}
    </button>
  );
}

/** Plain submit button with a pending state. */
export function PendingSubmit({ children, className = 'adm-btn adm-btn--ghost adm-btn--sm' }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? '…' : children}
    </button>
  );
}
