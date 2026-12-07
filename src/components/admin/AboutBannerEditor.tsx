'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { AboutBanner } from '@/content/types';
import { MAX_ALT } from '@/lib/hero';
import { DEFAULT_INTERVAL, MAX_INTERVAL, MAX_SLIDES, MIN_INTERVAL, MIN_SLIDES, parseAboutBannerInput, type BannerErrors } from '@/lib/about-banner';
import { ImagePicker } from './HeroEditor';

type Toast = { ok: boolean; text: string } | null;
type Slide = { key: number; image: string | null; alt: string };

const SIZE_HELP = 'Recommended 2000 x 700 px or larger. JPEG, PNG or WebP, up to 5 MB, saved as WebP.';

let nextKey = 1;
const toSlide = (s: { image: string; alt: string }): Slide => ({ key: nextKey++, image: s.image || null, alt: s.alt });

function FieldError({ text }: { text?: string }) {
  return text ? <span className="adm-error">{text}</span> : null;
}

/** About page banner: one image (plus optional phone image) or a 2–6 image slideshow. */
export function AboutBannerEditor({ initial }: { initial: AboutBanner }) {
  const baseId = useId();
  const [mode, setMode] = useState<AboutBanner['mode']>(initial.mode);
  const [image, setImage] = useState<string | null>(initial.image || null);
  const [imageMobile, setImageMobile] = useState<string | null>(initial.image_mobile);
  const [imageAlt, setImageAlt] = useState(initial.image_alt);
  const [slides, setSlides] = useState<Slide[]>(() => initial.slides.map(toSlide));
  const [interval, setIntervalValue] = useState(String(initial.interval || DEFAULT_INTERVAL));
  const [errors, setErrors] = useState<BannerErrors>({});
  const [toast, setToast] = useState<Toast>(null);
  const [saving, setSaving] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [armed, setArmed] = useState<number | null>(null);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const onBusy = (busy: boolean) => setBusyCount((n) => Math.max(0, n + (busy ? 1 : -1)));
  const announce = (text: string) => {
    if (liveRef.current) liveRef.current.textContent = text;
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  function chooseMode(next: AboutBanner['mode']) {
    setMode(next);
    // Starting a slideshow: begin with the current image plus an empty second slide.
    if (next === 'slideshow' && slides.length === 0) {
      setSlides([toSlide({ image: image ?? '', alt: imageAlt }), toSlide({ image: '', alt: '' })]);
    }
  }

  const updateSlide = (i: number, patch: Partial<Slide>) => setSlides((list) => list.map((s, n) => (n === i ? { ...s, ...patch } : s)));
  function move(from: number, to: number) {
    if (to < 0 || to >= slides.length || from === to) return;
    setSlides((list) => {
      const copy = [...list];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
    announce(`Slide moved to position ${to + 1} of ${slides.length}.`);
  }
  function remove(i: number) {
    setSlides((list) => list.filter((_, n) => n !== i));
    announce(`Slide ${i + 1} removed.`);
  }
  function add() {
    if (slides.length >= MAX_SLIDES) return;
    setSlides((list) => [...list, toSlide({ image: '', alt: '' })]);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      mode,
      image: image ?? '',
      image_mobile: imageMobile,
      image_alt: imageAlt,
      slides: slides.map((s) => ({ image: s.image ?? '', alt: s.alt })),
      interval: Number(interval),
    };
    const check = parseAboutBannerInput(payload);
    if (Object.keys(check.errors).length) {
      setErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/about-banner', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: BannerErrors; banner?: AboutBanner };
      if (res.ok && data.ok) {
        setErrors({});
        if (data.banner) setSlides(data.banner.slides.map(toSlide));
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

  const busy = saving || busyCount > 0;

  return (
    <form onSubmit={save} className="adm-form" noValidate aria-labelledby={`${baseId}-title`}>
      <h2 id={`${baseId}-title`} className="adm-subhead">
        Banner
      </h2>
      <fieldset className="adm-fieldset">
        <legend className="adm-legend">Media</legend>
        <label className="adm-check">
          <input type="radio" name={`${baseId}-mode`} value="single" checked={mode === 'single'} onChange={() => chooseMode('single')} />
          Single image
        </label>
        <label className="adm-check">
          <input type="radio" name={`${baseId}-mode`} value="slideshow" checked={mode === 'slideshow'} onChange={() => chooseMode('slideshow')} />
          Slideshow ({MIN_SLIDES} to {MAX_SLIDES} images, crossfade)
        </label>
        <FieldError text={errors.mode} />
      </fieldset>

      {mode === 'single' ? (
        <>
          <ImagePicker label="Banner image" value={image} onChange={setImage} required error={errors.image} onBusy={onBusy} help={SIZE_HELP} />
          <ImagePicker
            label="Phone image (optional)"
            value={imageMobile}
            onChange={setImageMobile}
            error={errors.image_mobile}
            onBusy={onBusy}
            help="Shown on screens up to 767 px wide instead of the banner image."
          />
          <div className="adm-field">
            <label htmlFor={`${baseId}-alt`}>Description (alt text, optional)</label>
            <input id={`${baseId}-alt`} className="adm-input" value={imageAlt} maxLength={MAX_ALT} onChange={(e) => setImageAlt(e.target.value)} />
            <span className="adm-help">Describe the picture for screen-reader users. Leave empty if it is only decoration.</span>
            <FieldError text={errors.image_alt} />
          </div>
        </>
      ) : (
        <>
          <p className="adm-help">{SIZE_HELP} Drag a slide by its handle, or use Up and Down, to change the order. The first slide loads first.</p>
          <ol className="adm-slides">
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
                  <span
                    className="adm-drag"
                    aria-hidden="true"
                    title="Drag to reorder"
                    onPointerDown={() => setArmed(i)}
                    onPointerUp={() => setArmed(null)}
                  >
                    ⠿
                  </span>
                  <strong>Slide {i + 1}</strong>
                  <div className="adm-row-actions">
                    <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move slide ${i + 1} up`}>
                      Up
                    </button>
                    <button
                      type="button"
                      className="adm-btn adm-btn--ghost adm-btn--sm"
                      onClick={() => move(i, i + 1)}
                      disabled={i === slides.length - 1}
                      aria-label={`Move slide ${i + 1} down`}
                    >
                      Down
                    </button>
                    <button type="button" className="adm-link-btn" onClick={() => remove(i)} aria-label={`Delete slide ${i + 1}`}>
                      Delete
                    </button>
                  </div>
                </div>
                <ImagePicker label="Image" value={s.image} onChange={(v) => updateSlide(i, { image: v })} required error={errors[`slides.${i}.image`]} onBusy={onBusy} />
                <div className="adm-field">
                  <label htmlFor={`${baseId}-alt-${s.key}`}>Description (alt text, optional)</label>
                  <input
                    id={`${baseId}-alt-${s.key}`}
                    className="adm-input"
                    value={s.alt}
                    maxLength={MAX_ALT}
                    onChange={(e) => updateSlide(i, { alt: e.target.value })}
                  />
                  <FieldError text={errors[`slides.${i}.alt`]} />
                </div>
              </li>
            ))}
          </ol>
          <FieldError text={errors.slides} />
          <div>
            <button type="button" className="adm-btn adm-btn--ghost" onClick={add} disabled={slides.length >= MAX_SLIDES}>
              Add slide
            </button>{' '}
            <span className="adm-help">
              {slides.length} of {MAX_SLIDES} slides
            </span>
          </div>
          <div className="adm-field">
            <label htmlFor={`${baseId}-interval`}>Change slide every (seconds)</label>
            <input
              id={`${baseId}-interval`}
              className="adm-input adm-input--narrow"
              type="number"
              min={MIN_INTERVAL}
              max={MAX_INTERVAL}
              step={1}
              value={interval}
              onChange={(e) => setIntervalValue(e.target.value)}
            />
            <span className="adm-help">
              {MIN_INTERVAL} to {MAX_INTERVAL} seconds (default {DEFAULT_INTERVAL}). The slideshow pauses while the pointer is over it; visitors who prefer
              reduced motion see the first slide only.
            </span>
            <FieldError text={errors.interval} />
          </div>
        </>
      )}

      <p ref={liveRef} className="adm-sr-only" aria-live="polite" />

      <div className="adm-actions">
        <button type="submit" className="adm-btn" disabled={busy} aria-busy={saving}>
          {saving ? 'Saving…' : busyCount > 0 ? 'Waiting for upload…' : 'Save banner'}
        </button>
        <a className="adm-link-btn" href="/about" target="_blank" rel="noopener">
          View the About page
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
