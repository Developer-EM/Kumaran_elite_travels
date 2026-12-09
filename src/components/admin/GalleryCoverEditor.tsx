'use client';
import { useEffect, useId, useState } from 'react';
import { MAX_ALT } from '@/lib/hero';
import { DEFAULT_GALLERY_COVER_ALT, parseGalleryCoverInput, type GalleryCoverErrors } from '@/lib/gallery-cover';
import { ImagePicker } from './HeroEditor';

type Toast = { ok: boolean; text: string } | null;

const SIZE_HELP = 'Recommended 1600 x 1000 px, landscape, ideally under 2 MB. JPEG, PNG or WebP (up to 5 MB), saved as WebP.';

/** Gallery page cover image: optional; without one the page shows its photos as before. */
export function GalleryCoverEditor({ initial }: { initial: { image: string | null; alt: string } }) {
  const id = useId();
  const [image, setImage] = useState<string | null>(initial.image);
  const [alt, setAlt] = useState(initial.alt);
  const [errors, setErrors] = useState<GalleryCoverErrors>({});
  const [toast, setToast] = useState<Toast>(null);
  const [saving, setSaving] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const onBusy = (busy: boolean) => setBusyCount((n) => Math.max(0, n + (busy ? 1 : -1)));

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  async function save(next: { image: string | null; alt: string }) {
    const check = parseGalleryCoverInput({ gallery_cover_image: next.image, gallery_cover_alt: next.alt });
    if (Object.keys(check.errors).length) {
      setErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/gallery-cover', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: GalleryCoverErrors };
      if (res.ok && data.ok) {
        setErrors({});
        setToast({ ok: true, text: next.image ? (data.message ?? 'Saved.') : 'Saved. The Gallery page uses its default look again.' });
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

  function useDefault() {
    setImage(null);
    setAlt('');
    void save({ image: null, alt: '' });
  }

  const busy = saving || busyCount > 0;

  return (
    <form
      className="adm-form"
      noValidate
      aria-labelledby={`${id}-title`}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ image, alt });
      }}
    >
      <h2 id={`${id}-title`} className="adm-subhead">
        Gallery page cover image
      </h2>
      <p className="adm-help">
        Shown beside the title at the top of the Gallery page. Without one, the page shows its photos as it does now.
      </p>
      <ImagePicker label="Cover image" value={image} onChange={setImage} error={errors.gallery_cover_image} onBusy={onBusy} help={SIZE_HELP} />

      <div className="adm-field">
        <span id={`${id}-pv`}>Preview</span>
        {image ? (
          // The cover fills its frame on the page (cropped to the frame), as here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={alt || DEFAULT_GALLERY_COVER_ALT}
            aria-describedby={`${id}-pv`}
            style={{ display: 'block', width: '100%', maxWidth: 480, aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 16, background: '#eee' }}
          />
        ) : (
          <span className="adm-help">No cover image: the Gallery page uses its default look.</span>
        )}
      </div>

      <div className="adm-field">
        <label htmlFor={`${id}-alt`}>Description (alt text, optional)</label>
        <input id={`${id}-alt`} className="adm-input" value={alt} maxLength={MAX_ALT} onChange={(e) => setAlt(e.target.value)} />
        <span className="adm-help">Describe the picture for screen-reader users. Empty: &quot;{DEFAULT_GALLERY_COVER_ALT}&quot;.</span>
        {errors.gallery_cover_alt ? <span className="adm-error">{errors.gallery_cover_alt}</span> : null}
      </div>

      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={busy} aria-busy={saving}>
          {saving ? 'Saving…' : busyCount > 0 ? 'Waiting for upload…' : 'Save cover image'}
        </button>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={useDefault} disabled={busy}>
          Remove / use default
        </button>
        <a className="adm-link-btn" href="/gallery" target="_blank" rel="noopener">
          View the Gallery page
        </a>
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
