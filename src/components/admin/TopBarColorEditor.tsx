'use client';
import { useEffect, useId, useState } from 'react';
import { DEFAULT_TOPBAR_BG, parseSiteSettingsInput, readableTextOn, type SettingsErrors } from '@/lib/site-settings';

type Toast = { ok: boolean; text: string } | null;
const HEX = /^#[0-9a-f]{6}$/i;

/** Top bar background colour (colour picker + hex field), saved through /api/admin/site-settings. */
export function TopBarColorEditor({ initial, phone }: { initial: string; phone: string }) {
  const id = useId();
  const [hex, setHex] = useState(initial);
  const [errors, setErrors] = useState<SettingsErrors>({});
  const [toast, setToast] = useState<Toast>(null);
  const [saving, setSaving] = useState(false);
  const valid = HEX.test(hex.trim());
  const bg = valid ? hex.trim() : DEFAULT_TOPBAR_BG;
  const fg = readableTextOn(bg);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const check = parseSiteSettingsInput({ topbar_bg: hex });
    if (Object.keys(check.errors).length) {
      setErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted field.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/site-settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: SettingsErrors };
      if (res.ok && data.ok) {
        setErrors({});
        setToast({ ok: true, text: data.message ?? 'Saved.' });
      } else if (res.status === 401) {
        setToast({ ok: false, text: 'Your session has expired. Sign in again in another tab, then save.' });
      } else {
        setErrors(data.errors ?? {});
        setToast({ ok: false, text: data.message ?? `Not saved (${res.status}).` });
      }
    } catch {
      setToast({ ok: false, text: 'Could not reach the server. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="adm-form" noValidate onSubmit={save}>
      <div className="adm-field">
        <label htmlFor={`${id}-hex`}>Top bar background color</label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="color"
            aria-label="Pick a colour"
            value={bg}
            onChange={(e) => setHex(e.target.value)}
            style={{ width: 48, height: 38, padding: 2, border: '1px solid #ccc', borderRadius: 6, background: '#fff', cursor: 'pointer' }}
          />
          <input
            id={`${id}-hex`}
            className="adm-input adm-input--narrow"
            value={hex}
            maxLength={7}
            spellCheck={false}
            autoComplete="off"
            pattern="#[0-9a-fA-F]{6}"
            aria-invalid={!valid || undefined}
            aria-describedby={`${id}-help`}
            onChange={(e) => setHex(e.target.value)}
          />
          <button type="button" className="adm-link-btn" onClick={() => setHex(DEFAULT_TOPBAR_BG)}>
            Reset to default ({DEFAULT_TOPBAR_BG})
          </button>
        </div>
        <span className="adm-help" id={`${id}-help`}>
          The thin bar above the menu on large screens (phone numbers and Contact Us). Hex colour, #RRGGBB. The text turns black or white automatically so it
          stays readable.
        </span>
        {!valid ? <span className="adm-error">Enter a colour as #RRGGBB.</span> : null}
        {errors.topbar_bg ? <span className="adm-error">{errors.topbar_bg}</span> : null}
      </div>
      <div
        aria-hidden="true"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 40, padding: '0 16px', borderRadius: 6, border: '1px solid #ddd', background: bg, color: fg, fontSize: 13.5, fontWeight: 500 }}
      >
        <span>{phone || '+91 …'}</span>
        <span>Contact Us</span>
      </div>
      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save top bar colour'}
        </button>
      </div>
      <div className="adm-toast-region" aria-live="polite">
        {toast ? (
          <div className={`adm-toast ${toast.ok ? 'adm-toast--ok' : 'adm-toast--err'}`} role={toast.ok ? 'status' : 'alert'}>
            <span>{toast.text}</span>
            <button type="button" className="adm-link-btn" onClick={() => setToast(null)} aria-label="Close message">
              ✕
            </button>
          </div>
        ) : null}
      </div>
    </form>
  );
}
