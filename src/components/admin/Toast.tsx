'use client';
import { useCallback, useEffect, useState } from 'react';

export type ToastMessage = { ok: boolean; text: string } | null;

/** A toast that closes itself after 6 seconds (same timing as the other admin editors). */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const close = useCallback(() => setToast(null), []);
  return { toast, setToast, close };
}

/** The admin's shared toast markup (.adm-toast), announced to screen readers. */
export function ToastRegion({ toast, onClose, silent }: { toast: ToastMessage; onClose: () => void; silent?: boolean }) {
  return (
    <div className="adm-toast-region" aria-live={silent ? undefined : 'polite'}>
      {toast ? (
        <div className={`adm-toast ${toast.ok ? 'adm-toast--ok' : 'adm-toast--err'}`} role={silent ? undefined : toast.ok ? 'status' : 'alert'}>
          <span>{toast.text}</span>
          <button type="button" className="adm-link-btn" onClick={onClose} aria-label="Close message">
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}
