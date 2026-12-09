'use client';
import { useState } from 'react';
import { ToastRegion, useToast } from './Toast';

/**
 * Gallery list: the "Featured" star (shown on the Home page gallery). Switches at once
 * (optimistic) and saves through /api/admin/gallery-featured; on failure it switches back and
 * shows an error toast.
 */
export function FeaturedToggle({ id, initial, published, title }: { id: string; initial: boolean; published: boolean; title: string }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { toast, setToast, close } = useToast();

  async function toggle() {
    if (busy) return; // one save at a time
    const next = !on;
    setOn(next);
    setBusy(true);
    try {
      const res = await fetch('/api/admin/gallery-featured', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, featured: next }) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; featured?: boolean; message?: string };
      if (res.ok && data.ok) setOn(data.featured ?? next);
      else {
        setOn(!next);
        setToast({ ok: false, text: res.status === 401 ? 'Your session has expired. Sign in again, then try again.' : (data.message ?? `Not saved (${res.status}).`) });
      }
    } catch {
      setOn(!next);
      setToast({ ok: false, text: 'Could not reach the server. Check your connection and try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-featured">
      <button
        type="button"
        className={`adm-star${on ? ' is-on' : ''}`}
        aria-pressed={on}
        aria-label={`Featured on the Home page: ${title}`}
        title={on ? 'Featured — click to remove from the Home page' : 'Not featured — click to show on the Home page'}
        onClick={toggle}
        aria-busy={busy || undefined}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <path
            d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"
            fill={on ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {on && !published ? <span className="adm-featured-note">Featured, but hidden because it is unpublished</span> : null}
      <ToastRegion toast={toast} onClose={close} />
    </div>
  );
}
