'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { HeroMediaType, HeroSection, HeroSlide } from '@/content/types';
import { MAX_ALT, MAX_INTERVAL, MAX_SLIDES, MIN_INTERVAL, MIN_SLIDES, parseHeroInput, type HeroErrors } from '@/lib/hero';
import { MAX_UPLOAD_BYTES, MAX_VIDEO_BYTES, VIDEO_WARN_BYTES } from '@/lib/admin/media';
import { LivePreview } from './LivePreview';
import { prepareImage } from './prepare-image';

const MB = 1024 * 1024;
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
const VIDEO_ACCEPT = 'video/mp4,video/webm';
const MODES: { value: HeroMediaType; label: string; help: string }[] = [
  { value: 'image', label: 'Image', help: 'One full-width photo' },
  { value: 'video', label: 'Video', help: 'Silent looping video' },
  { value: 'slideshow', label: 'Slideshow', help: `${MIN_SLIDES}–${MAX_SLIDES} photos, crossfading` },
];

type Toast = { ok: boolean; text: string } | null;

async function uploadFile(file: File, kind: 'image' | 'video'): Promise<{ url?: string; error?: string }> {
  const okType = kind === 'image' ? /^image\/(jpeg|png|webp)$/ : /^video\/(mp4|webm)$/;
  if (file.type && !okType.test(file.type)) return { error: kind === 'image' ? 'Use a JPEG, PNG or WebP image.' : 'Use an MP4 or WebM video.' };
  const body = new FormData();
  body.set('kind', kind);
  // Very large photos are shrunk in the browser first so they fit the 5 MB limit; the server
  // still checks the file and converts it to WebP.
  const prepared = kind === 'image' ? await prepareImage(file) : file;
  const limit = kind === 'image' ? MAX_UPLOAD_BYTES : MAX_VIDEO_BYTES;
  if (prepared.size > limit) return { error: `The file is larger than ${limit / MB} MB.` };
  body.set('file', prepared);
  try {
    const res = await fetch('/api/admin/upload', { method: 'POST', body });
    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string; message?: string };
    if (res.status === 401) return { error: 'Your session has expired. Sign in again, then retry.' };
    if (!res.ok || !data.url) return { error: data.error ?? data.message ?? `Upload failed (${res.status}).` };
    return { url: data.url };
  } catch {
    return { error: 'Upload failed. Check your connection and try again.' };
  }
}

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <span className="adm-error" id={id}>
      {text}
    </span>
  ) : null;
}

/** URL field with upload, preview and remove. */
function MediaPicker(props: {
  label: string;
  kind: 'image' | 'video';
  value: string | null;
  onChange: (url: string | null) => void;
  required?: boolean;
  help?: string;
  error?: string;
  onBusy: (busy: boolean) => void;
}) {
  const { label, kind, value, onChange, required, help, error, onBusy } = props;
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [warning, setWarning] = useState('');

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    setWarning(kind === 'video' && file.size > VIDEO_WARN_BYTES ? `This video is ${(file.size / MB).toFixed(1)} MB. Videos over ${VIDEO_WARN_BYTES / MB} MB load slowly on phones — consider a shorter or more compressed clip.` : '');
    setBusy(true);
    onBusy(true);
    const result = await uploadFile(file, kind);
    setBusy(false);
    onBusy(false);
    if (result.error) setProblem(result.error);
    else onChange(result.url ?? null);
  }

  const describedBy = [help ? `${id}-help` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className="adm-field">
      <label htmlFor={`${id}-url`}>
        {label}
        {required ? <span className="adm-req"> *</span> : null}
      </label>
      <div className="adm-image">
        {value ? (
          kind === 'video' ? (
            <video className="adm-thumb adm-thumb--video" src={value} muted loop playsInline autoPlay controls={false} aria-label="Video preview" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="adm-thumb" src={value} alt="" />
          )
        ) : (
          <span className="adm-thumb" aria-hidden="true" />
        )}
        <div>
          <input
            id={`${id}-url`}
            className="adm-input"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value.trim() || null)}
            placeholder={kind === 'video' ? 'Upload, or paste an https:// link to an .mp4/.webm' : '/assets/… or uploaded image link'}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <div className="adm-image-row">
            <label className="adm-btn adm-btn--ghost adm-btn--sm">
              {busy ? 'Uploading…' : kind === 'video' ? 'Upload video' : 'Upload image'}
              <input type="file" accept={kind === 'video' ? VIDEO_ACCEPT : IMAGE_ACCEPT} onChange={onFile} disabled={busy} hidden />
            </label>
            {value ? (
              <button type="button" className="adm-link-btn" onClick={() => onChange(null)}>
                Remove
              </button>
            ) : null}
            {help ? (
              <span className="adm-help" id={`${id}-help`}>
                {help}
              </span>
            ) : null}
          </div>
          {warning ? <span className="adm-warn" role="status">{warning}</span> : null}
          {problem ? (
            <span className="adm-error" role="alert">
              {problem}
            </span>
          ) : null}
          <FieldError id={`${id}-err`} text={error} />
        </div>
      </div>
    </div>
  );
}

export function HeroEditor({ initial }: { initial: HeroSection }) {
  const [hero, setHero] = useState<HeroSection>(initial);
  const [errors, setErrors] = useState<HeroErrors>({});
  const [toast, setToast] = useState<Toast>(null);
  const [saving, setSaving] = useState(false);
  const [busyCount, setBusyCount] = useState(0);
  const [version, setVersion] = useState(0);
  const [slideBusy, setSlideBusy] = useState(false);
  const [slideProblem, setSlideProblem] = useState('');
  const [newSlideUrl, setNewSlideUrl] = useState('');
  const dragFrom = useRef<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();

  const set = <K extends keyof HeroSection>(key: K, value: HeroSection[K]) => setHero((h) => ({ ...h, [key]: value }));
  const onBusy = (busy: boolean) => setBusyCount((n) => Math.max(0, n + (busy ? 1 : -1)));

  // Uploads and reordering change state without an input event: tell the live preview.
  useEffect(() => {
    formRef.current?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [hero]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  const setSlides = (fn: (s: HeroSlide[]) => HeroSlide[]) => setHero((h) => ({ ...h, slides: fn(h.slides) }));
  const move = (from: number, to: number) =>
    setSlides((s) => {
      if (to < 0 || to >= s.length || from === to) return s;
      const next = [...s];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });

  async function addSlideFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const room = MAX_SLIDES - hero.slides.length;
    if (!files.length) return;
    setSlideProblem(files.length > room ? `Only ${room} more image${room === 1 ? '' : 's'} can be added (maximum ${MAX_SLIDES}).` : '');
    setSlideBusy(true);
    onBusy(true);
    for (const file of files.slice(0, Math.max(0, room))) {
      const result = await uploadFile(file, 'image');
      if (result.error) setSlideProblem(`${file.name}: ${result.error}`);
      else if (result.url) setSlides((s) => (s.length < MAX_SLIDES ? [...s, { image: result.url as string, alt: '' }] : s));
    }
    setSlideBusy(false);
    onBusy(false);
  }

  function addSlideUrl() {
    const url = newSlideUrl.trim();
    if (!url) return;
    if (!/^(https:\/\/|\/(?!\/))/.test(url)) return setSlideProblem('Use a path starting with / or an https:// link.');
    if (hero.slides.length >= MAX_SLIDES) return setSlideProblem(`A slideshow can have at most ${MAX_SLIDES} images.`);
    setSlides((s) => [...s, { image: url, alt: '' }]);
    setNewSlideUrl('');
    setSlideProblem('');
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const check = parseHeroInput(hero);
    if (Object.keys(check.errors).length) {
      setErrors(check.errors);
      setToast({ ok: false, text: 'Not saved — please fix the highlighted fields.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/hero', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(hero) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; errors?: HeroErrors; hero?: HeroSection };
      if (res.ok && data.ok) {
        setErrors({});
        if (data.hero) setHero(data.hero);
        setVersion((v) => v + 1);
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

  const slideErrors = Object.entries(errors).filter(([k]) => k.startsWith('slides.')).map(([, v]) => v);
  const busy = saving || busyCount > 0;

  return (
    <div className="adm-split">
      <form ref={formRef} onSubmit={save} className="adm-form" noValidate>
        <input type="hidden" name="hero_json" value={JSON.stringify(hero)} />

        <fieldset className="adm-fieldset adm-modes" aria-describedby={errors.media_type ? `${baseId}-mode-err` : undefined}>
          <legend className="adm-legend">Media type</legend>
          <div className="adm-modes-row">
            {MODES.map((m) => (
              <label key={m.value} className={`adm-mode${hero.media_type === m.value ? ' is-on' : ''}`}>
                <input type="radio" name="media_type" value={m.value} checked={hero.media_type === m.value} onChange={() => set('media_type', m.value)} />
                <span>
                  <strong>{m.label}</strong>
                  <small>{m.help}</small>
                </span>
              </label>
            ))}
          </div>
          <FieldError id={`${baseId}-mode-err`} text={errors.media_type} />
          <span className="adm-help">The hero shows only this media — no text or buttons. Settings of the other types are kept.</span>
        </fieldset>

        {hero.media_type === 'image' ? (
          <section aria-label="Image settings">
            <MediaPicker label="Image (desktop)" kind="image" value={hero.image} onChange={(v) => set('image', v)} required error={errors.image} onBusy={onBusy} help="JPEG, PNG or WebP, up to 5 MB. Landscape, at least 1920 px wide. Saved as WebP." />
            <MediaPicker label="Phone image (optional)" kind="image" value={hero.image_mobile} onChange={(v) => set('image_mobile', v)} error={errors.image_mobile} onBusy={onBusy} help="Shown on screens up to 767 px wide. Portrait works best." />
          </section>
        ) : null}

        {hero.media_type === 'video' ? (
          <section aria-label="Video settings">
            <MediaPicker label="Video" kind="video" value={hero.video_url} onChange={(v) => set('video_url', v)} required error={errors.video_url} onBusy={onBusy} help={`MP4 or WebM, up to ${MAX_VIDEO_BYTES / MB} MB. Plays muted and on a loop.`} />
            <MediaPicker label="Poster image" kind="image" value={hero.poster} onChange={(v) => set('poster', v)} error={errors.poster} onBusy={onBusy} help="Shown while the video loads, and instead of it for visitors who turn off animations." />
          </section>
        ) : null}

        {hero.media_type === 'image' || hero.media_type === 'video' ? (
          <div className="adm-field">
            <label htmlFor={`${baseId}-alt`}>Description (alt text, optional)</label>
            <input
              id={`${baseId}-alt`}
              className="adm-input"
              value={hero.image_alt}
              maxLength={MAX_ALT}
              onChange={(e) => set('image_alt', e.target.value)}
              aria-describedby={`${baseId}-alt-help`}
              aria-invalid={errors.image_alt ? true : undefined}
            />
            <span className="adm-help" id={`${baseId}-alt-help`}>
              Describe the picture for visitors who use screen readers. Leave empty if it is only decoration.
            </span>
            <FieldError id={`${baseId}-alt-err`} text={errors.image_alt} />
          </div>
        ) : null}

        {hero.media_type === 'slideshow' ? (
          <section aria-label="Slideshow settings">
            <div className="adm-field">
              <span className="adm-legend">
                Slides <span className="adm-muted">({hero.slides.length} of {MAX_SLIDES}, at least {MIN_SLIDES})</span>
              </span>
              <span className="adm-help">Drag to reorder, or use the arrow buttons. The first slide loads first, so put your best photo first.</span>
              <ol className="adm-slides">
                {hero.slides.map((s, i) => (
                  <li
                    key={`${s.image}-${i}`}
                    className="adm-slide"
                    draggable
                    onDragStart={() => (dragFrom.current = i)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragFrom.current !== null) move(dragFrom.current, i);
                      dragFrom.current = null;
                    }}
                  >
                    <span className="adm-slide-grip" aria-hidden="true">
                      ⋮⋮
                    </span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="adm-thumb" src={s.image} alt="" />
                    <div className="adm-slide-body">
                      <label htmlFor={`${baseId}-slide-${i}`}>Slide {i + 1} description (alt text, optional)</label>
                      <input
                        id={`${baseId}-slide-${i}`}
                        className="adm-input"
                        value={s.alt}
                        maxLength={MAX_ALT}
                        onChange={(e) => setSlides((list) => list.map((x, n) => (n === i ? { ...x, alt: e.target.value } : x)))}
                      />
                      {errors[`slides.${i}.image`] ? <span className="adm-error">{errors[`slides.${i}.image`]}</span> : null}
                    </div>
                    <div className="adm-slide-actions">
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move slide ${i + 1} up`}>
                        ↑
                      </button>
                      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => move(i, i + 1)} disabled={i === hero.slides.length - 1} aria-label={`Move slide ${i + 1} down`}>
                        ↓
                      </button>
                      <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => setSlides((list) => list.filter((_, n) => n !== i))} aria-label={`Delete slide ${i + 1}`}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="adm-image-row">
                <label className={`adm-btn adm-btn--ghost adm-btn--sm${hero.slides.length >= MAX_SLIDES ? ' is-disabled' : ''}`}>
                  {slideBusy ? 'Uploading…' : 'Upload images'}
                  <input type="file" accept={IMAGE_ACCEPT} multiple onChange={addSlideFiles} disabled={slideBusy || hero.slides.length >= MAX_SLIDES} hidden />
                </label>
                <input
                  className="adm-input adm-input--inline"
                  value={newSlideUrl}
                  onChange={(e) => setNewSlideUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSlideUrl();
                    }
                  }}
                  placeholder="or paste an image link"
                  aria-label="Image link to add as a slide"
                />
                <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={addSlideUrl} disabled={hero.slides.length >= MAX_SLIDES}>
                  Add
                </button>
              </div>
              {slideProblem ? (
                <span className="adm-error" role="alert">
                  {slideProblem}
                </span>
              ) : null}
              <FieldError id={`${baseId}-slides-err`} text={errors.slides} />
              {slideErrors.length && !errors.slides ? <span className="adm-error">Some slides need attention (see above).</span> : null}
            </div>
            <div className="adm-field">
              <label htmlFor={`${baseId}-interval`}>Seconds per slide</label>
              <input
                id={`${baseId}-interval`}
                type="number"
                className="adm-input adm-input--short"
                min={MIN_INTERVAL}
                max={MAX_INTERVAL}
                step={1}
                value={Number.isFinite(hero.slide_interval) ? hero.slide_interval : ''}
                onChange={(e) => set('slide_interval', e.target.value === '' ? Number.NaN : Number(e.target.value))}
                aria-invalid={errors.slide_interval ? true : undefined}
              />
              <span className="adm-help">
                {MIN_INTERVAL}–{MAX_INTERVAL} seconds (default 5). The slideshow pauses while a visitor points at it, and does not move for visitors who turn off animations.
              </span>
              <FieldError id={`${baseId}-interval-err`} text={errors.slide_interval} />
            </div>
          </section>
        ) : null}

        <div className="adm-actions">
          <button type="submit" className="adm-btn" disabled={busy} aria-busy={saving}>
            {saving ? 'Saving…' : busyCount > 0 ? 'Waiting for upload…' : 'Save hero'}
          </button>
        </div>
      </form>

      <LivePreview formRef={formRef} url="/api/admin/preview/hero" version={version} />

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
    </div>
  );
}
