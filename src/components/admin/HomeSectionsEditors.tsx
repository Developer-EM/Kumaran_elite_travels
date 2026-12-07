'use client';
import { useEffect, useId, useState } from 'react';
import {
  DEFAULT_GALLERY_COLOR,
  DEFAULT_GOOGLE_REVIEW_URL,
  MAX_REVIEW_URL,
  parseHomeSectionsInput,
  type GalleryBackground,
  type GalleryBackgroundMode,
  type SectionErrors,
} from '@/lib/home-sections';

type Toast = { ok: boolean; text: string } | null;
const HEX = /^#[0-9a-f]{6}$/i;

function FieldError({ text }: { text?: string }) {
  return text ? <span className="adm-error">{text}</span> : null;
}

function ToastRegion({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  return (
    <div className="adm-toast-region" aria-live="polite">
      {toast ? (
        <div className={`adm-toast ${toast.ok ? 'adm-toast--ok' : 'adm-toast--err'}`} role={toast.ok ? 'status' : 'alert'}>
          <span>{toast.text}</span>
          <button type="button" className="adm-link-btn" onClick={onClose} aria-label="Close message">
            ✕
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Saves through /api/admin/home-sections (admin session + same-origin check on the server). */
function useSave() {
  const [toast, setToast] = useState<Toast>(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<SectionErrors>({});

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  async function save(payload: Record<string, unknown>) {
    const check = parseHomeSectionsInput(payload);
    if (Object.keys(check.errors).length) {
      setErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/home-sections', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: SectionErrors };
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
  return { save, saving, errors, toast, closeToast: () => setToast(null) };
}

/** Home Gallery background: a solid colour, or the centred gallery photo, blurred. */
export function GalleryBackgroundEditor({ initial, sampleImage }: { initial: GalleryBackground; sampleImage: string | null }) {
  const id = useId();
  const [mode, setMode] = useState<GalleryBackgroundMode>(initial.mode);
  const [hex, setHex] = useState(initial.color);
  const { save, saving, errors, toast, closeToast } = useSave();
  const valid = HEX.test(hex.trim());
  const previewColor = valid ? hex.trim() : DEFAULT_GALLERY_COLOR;

  return (
    <form
      className="adm-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save({ gallery_background: { mode, color: hex.trim() } });
      }}
    >
      <fieldset className="adm-fieldset">
        <legend className="adm-legend">Gallery section background</legend>
        <label className="adm-check">
          <input type="radio" name={`${id}-mode`} value="color" checked={mode === 'color'} onChange={() => setMode('color')} />
          Colour — one solid colour behind the gallery
        </label>
        <label className="adm-check">
          <input type="radio" name={`${id}-mode`} value="blur" checked={mode === 'blur'} onChange={() => setMode('blur')} />
          Blurred gallery photo — the photo in the centre, blurred and darkened, changes with each photo
        </label>
        <FieldError text={errors['gallery_background.mode']} />
      </fieldset>

      <div className="adm-field">
        <label htmlFor={`${id}-hex`}>{mode === 'color' ? 'Background colour' : 'Colour shown while the photo loads'}</label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="color"
            aria-label="Pick a colour"
            value={previewColor}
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
            onChange={(e) => setHex(e.target.value)}
          />
          <button type="button" className="adm-link-btn" onClick={() => setHex(DEFAULT_GALLERY_COLOR)}>
            Reset to default ({DEFAULT_GALLERY_COLOR})
          </button>
        </div>
        <span className="adm-help">Hex colour, #RRGGBB. The heading and captions are white, so choose a dark colour.</span>
        {!valid ? <span className="adm-error">Enter a colour as #RRGGBB.</span> : null}
        <FieldError text={errors['gallery_background.color']} />
      </div>

      <div className="adm-field">
        <span>Preview</span>
        <div
          aria-hidden="true"
          style={{ position: 'relative', overflow: 'hidden', borderRadius: 10, height: 140, maxWidth: 420, background: previewColor, display: 'grid', placeItems: 'center' }}
        >
          {mode === 'blur' && sampleImage ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sampleImage} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(12px)', transform: 'scale(1.15)' }} />
              <span style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.55)' }} />
            </>
          ) : null}
          <span style={{ position: 'relative', color: '#fff', fontFamily: 'Georgia, serif', fontSize: 18, fontWeight: 600 }}>Moments From Our Journeys</span>
        </div>
        <span className="adm-help">
          {mode === 'blur'
            ? sampleImage
              ? 'Example with the first home gallery photo. On the website the background follows the photo in the centre and crossfades when it changes.'
              : 'No photos are marked "Show in the home page gallery" yet, so the colour is shown.'
            : 'The whole Gallery section uses this colour.'}
        </span>
      </div>

      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={saving || !valid} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save gallery background'}
        </button>
        <a className="adm-link-btn" href="/#gallery" target="_blank" rel="noopener">
          View the gallery
        </a>
      </div>
      <ToastRegion toast={toast} onClose={closeToast} />
    </form>
  );
}

/** The "Write a Google review" button under the home testimonials. Empty = no button. */
export function GoogleReviewLinkEditor({ initial }: { initial: string }) {
  const id = useId();
  const [url, setUrl] = useState(initial);
  const { save, saving, errors, toast, closeToast } = useSave();

  return (
    <form
      className="adm-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save({ google_review_url: url.trim() });
      }}
    >
      <div className="adm-field">
        <label htmlFor={`${id}-url`}>Google review link</label>
        <input
          id={`${id}-url`}
          className="adm-input"
          type="url"
          inputMode="url"
          value={url}
          maxLength={MAX_REVIEW_URL}
          placeholder={DEFAULT_GOOGLE_REVIEW_URL}
          onChange={(e) => setUrl(e.target.value)}
        />
        <span className="adm-help">
          Opens in a new tab from the &ldquo;Write a Google review&rdquo; button below the reviews on the home page. Must start with https://. Leave empty to hide the button.
        </span>
        <FieldError text={errors.google_review_url} />
      </div>
      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={saving} aria-busy={saving}>
          {saving ? 'Saving…' : 'Save link'}
        </button>
        <button type="button" className="adm-link-btn" onClick={() => setUrl(DEFAULT_GOOGLE_REVIEW_URL)}>
          Use the default link
        </button>
        <a className="adm-link-btn" href="/#reviews" target="_blank" rel="noopener">
          View the reviews
        </a>
      </div>
      <ToastRegion toast={toast} onClose={closeToast} />
    </form>
  );
}
