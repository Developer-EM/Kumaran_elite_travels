'use client';
import { useEffect, useId, useRef, useState } from 'react';
import {
  DEFAULT_GALLERY_COLOR,
  DEFAULT_GOOGLE_REVIEW_URL,
  MAX_HERO_SLIDES,
  MAX_REVIEW_URL,
  MAX_SLIDE_ALT,
  MAX_SLIDE_HEADING,
  parseHomeSectionsInput,
  type GalleryBackground,
  type GalleryBackgroundMode,
  type HeroSlide,
  type SectionErrors,
} from '@/lib/home-sections';
import { ImagePicker } from './HeroEditor';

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

type SlideRow = { key: number; image: string | null; alt: string; heading: string };
let nextSlideKey = 1;
const toRow = (s: HeroSlide): SlideRow => ({ key: nextSlideKey++, image: s.image || null, alt: s.alt, heading: s.heading });

/**
 * Home hero carousel: extra slides after the hero image (which is always slide 1). Upload,
 * reorder (drag or Up/Down), remove, with optional alt text and heading per slide. No extra
 * slides = the single hero image, as before.
 */
export function HeroSlidesEditor({ initial }: { initial: HeroSlide[] }) {
  const id = useId();
  const { save, saving, errors, toast, closeToast } = useSave();
  const [slides, setSlides] = useState<SlideRow[]>(() => initial.map(toRow));
  const [busyCount, setBusyCount] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const onBusy = (busy: boolean) => setBusyCount((n) => Math.max(0, n + (busy ? 1 : -1)));
  const announce = (text: string) => {
    if (liveRef.current) liveRef.current.textContent = text;
  };
  const update = (i: number, patch: Partial<SlideRow>) => setSlides((list) => list.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  function move(from: number, to: number) {
    if (to < 0 || to >= slides.length || from === to) return;
    setSlides((list) => {
      const copy = [...list];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
    announce(`Slide moved to position ${to + 2} of ${slides.length + 1}.`);
  }
  function remove(i: number) {
    setSlides((list) => list.filter((_, n) => n !== i));
    announce(`Slide ${i + 2} removed.`);
  }
  function add() {
    if (slides.length < MAX_HERO_SLIDES) setSlides((list) => [...list, toRow({ image: '', alt: '', heading: '' })]);
  }

  const busy = saving || busyCount > 0;
  return (
    <form
      className="adm-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        save({ hero_slides: slides.map((s) => ({ image: s.image ?? '', alt: s.alt, heading: s.heading })) });
      }}
    >
      <h3 className="adm-subhead">Carousel slides</h3>
      <p className="adm-help">
        Slide 1 is the hero image above. Add up to {MAX_HERO_SLIDES} more to turn the hero into a carousel (it changes every 5 seconds, with arrows and
        dots). Landscape images, ideally 1920 px wide or more; JPEG, PNG or WebP, up to 5 MB. Drag a slide by its handle, or use Up and Down, to change
        the order.
      </p>
      {slides.length ? (
        <ol className="adm-slides" start={2}>
          {slides.map((s, i) => (
            <li
              key={s.key}
              className={`adm-slide${dragFrom === i ? ' is-dragging' : ''}`}
              draggable={armed === i}
              onDragStart={(e) => {
                setDragFrom(i);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', String(i));
              }}
              onDragOver={(e) => {
                if (dragFrom !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragFrom !== null) move(dragFrom, i);
                setDragFrom(null);
              }}
              onDragEnd={() => {
                setDragFrom(null);
                setArmed(null);
              }}
            >
              <div className="adm-slide-head">
                <span className="adm-drag" aria-hidden="true" title="Drag to reorder" onPointerDown={() => setArmed(i)} onPointerUp={() => setArmed(null)}>
                  ⠿
                </span>
                <strong>Slide {i + 2}</strong>
                <div className="adm-row-actions">
                  <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move slide ${i + 2} up`}>
                    Up
                  </button>
                  <button
                    type="button"
                    className="adm-btn adm-btn--ghost adm-btn--sm"
                    onClick={() => move(i, i + 1)}
                    disabled={i === slides.length - 1}
                    aria-label={`Move slide ${i + 2} down`}
                  >
                    Down
                  </button>
                  <button type="button" className="adm-link-btn" onClick={() => remove(i)} aria-label={`Delete slide ${i + 2}`}>
                    Delete
                  </button>
                </div>
              </div>
              <ImagePicker label="Image" value={s.image} onChange={(v) => update(i, { image: v })} required error={errors[`hero_slides.${i}.image`]} onBusy={onBusy} />
              <div className="adm-field">
                <label htmlFor={`${id}-heading-${s.key}`}>Heading (optional)</label>
                <input
                  id={`${id}-heading-${s.key}`}
                  className="adm-input"
                  value={s.heading}
                  maxLength={MAX_SLIDE_HEADING}
                  onChange={(e) => update(i, { heading: e.target.value })}
                />
                <span className="adm-help">A short caption shown on this slide, e.g. “Kodaikanal hills”. The site title stays on every slide.</span>
                <FieldError text={errors[`hero_slides.${i}.heading`]} />
              </div>
              <div className="adm-field">
                <label htmlFor={`${id}-alt-${s.key}`}>Description (alt text, optional)</label>
                <input id={`${id}-alt-${s.key}`} className="adm-input" value={s.alt} maxLength={MAX_SLIDE_ALT} onChange={(e) => update(i, { alt: e.target.value })} />
                <FieldError text={errors[`hero_slides.${i}.alt`]} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="adm-muted">No extra slides: the hero shows the single image above.</p>
      )}
      <FieldError text={errors.hero_slides} />
      <div>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={add} disabled={slides.length >= MAX_HERO_SLIDES}>
          Add slide
        </button>{' '}
        <span className="adm-help">
          {slides.length + 1} of {MAX_HERO_SLIDES + 1} slides (including the hero image)
        </span>
      </div>
      <p ref={liveRef} className="adm-sr-only" aria-live="polite" />
      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={busy} aria-busy={saving}>
          {saving ? 'Saving…' : busyCount > 0 ? 'Waiting for upload…' : 'Save slides'}
        </button>
        <a className="adm-link-btn" href="/" target="_blank" rel="noopener">
          View the home page
        </a>
      </div>
      <ToastRegion toast={toast} onClose={closeToast} />
    </form>
  );
}
