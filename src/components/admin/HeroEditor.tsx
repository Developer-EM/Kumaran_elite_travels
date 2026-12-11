'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { HeroSection } from '@/content/types';
import { MAX_ALT, parseHeroInput, type HeroErrors } from '@/lib/hero';
import { MAX_UPLOAD_BYTES } from '@/lib/admin/media';
import { LivePreview } from './LivePreview';
import { prepareImage } from './prepare-image';
import { thumbUrl } from '@/lib/thumb';

const MB = 1024 * 1024;
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';

type Toast = { ok: boolean; text: string } | null;

async function uploadImage(file: File): Promise<{ url?: string; error?: string }> {
  if (file.type && !/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: 'Use a JPEG, PNG or WebP image.' };
  const body = new FormData();
  body.set('kind', 'image');
  // Very large photos are shrunk in the browser first so they fit the 5 MB limit; the server
  // still checks the file and converts it to WebP.
  const prepared = await prepareImage(file);
  if (prepared.size > MAX_UPLOAD_BYTES) return { error: `The file is larger than ${MAX_UPLOAD_BYTES / MB} MB.` };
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

/** Natural size of the chosen image, so the editor can say how large the hero will be. */
function useImageSize(url: string | null): string {
  const [size, setSize] = useState('');
  useEffect(() => {
    setSize('');
    if (!url) return;
    const img = new Image();
    img.onload = () => setSize(`${img.naturalWidth} × ${img.naturalHeight} px`);
    img.src = url;
    return () => {
      img.onload = null;
    };
  }, [url]);
  return size;
}

/** URL field with upload, preview and remove. */
export function ImagePicker(props: {
  label: string;
  value: string | null;
  onChange: (url: string | null) => void;
  required?: boolean;
  help?: string;
  error?: string;
  onBusy: (busy: boolean) => void;
}) {
  const { label, value, onChange, required, help, error, onBusy } = props;
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const size = useImageSize(value);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProblem('');
    setBusy(true);
    onBusy(true);
    const result = await uploadImage(file);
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
          // eslint-disable-next-line @next/next/no-img-element
          <img className="adm-thumb" src={thumbUrl(value)} alt="" decoding="async" />
        ) : (
          <span className="adm-thumb" aria-hidden="true" />
        )}
        <div>
          <input
            id={`${id}-url`}
            className="adm-input"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value.trim() || null)}
            placeholder="/assets/… or uploaded image link"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <div className="adm-image-row">
            <label className="adm-btn adm-btn--ghost adm-btn--sm">
              {busy ? 'Uploading…' : 'Upload image'}
              <input type="file" accept={IMAGE_ACCEPT} onChange={onFile} disabled={busy} hidden />
            </label>
            {value ? (
              <button type="button" className="adm-link-btn" onClick={() => onChange(null)}>
                Remove
              </button>
            ) : null}
            {help ? (
              <span className="adm-help" id={`${id}-help`}>
                {help}
                {size ? ` This image: ${size}.` : ''}
              </span>
            ) : null}
          </div>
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
  const formRef = useRef<HTMLFormElement>(null);
  const baseId = useId();

  const set = <K extends keyof HeroSection>(key: K, value: HeroSection[K]) => setHero((h) => ({ ...h, [key]: value }));
  const onBusy = (busy: boolean) => setBusyCount((n) => Math.max(0, n + (busy ? 1 : -1)));

  // Uploads change state without an input event: tell the live preview.
  useEffect(() => {
    formRef.current?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [hero]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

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
      const res = await fetch('/api/admin/hero', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.data) });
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

  const busy = saving || busyCount > 0;
  const { image_size: _a, image_mobile_size: _b, ...stored } = hero;

  return (
    <div className="adm-split">
      <form ref={formRef} onSubmit={save} className="adm-form" noValidate>
        <input type="hidden" name="hero_json" value={JSON.stringify(stored)} />

        <ImagePicker
          label="Hero image"
          value={hero.image}
          onChange={(v) => set('image', v)}
          required
          error={errors.image}
          onBusy={onBusy}
          help="JPEG, PNG or WebP, up to 5 MB, saved as WebP. Landscape, ideally 1920 px wide or more: the hero fills the full screen width."
        />
        <ImagePicker
          label="Phone image (optional)"
          value={hero.image_mobile}
          onChange={(v) => set('image_mobile', v)}
          error={errors.image_mobile}
          onBusy={onBusy}
          help="Shown on screens up to 767 px wide instead of the hero image. Portrait (e.g. 4:5) works best."
        />

        {!hero.image_mobile ? (
          <div className="adm-field">
            <label htmlFor={`${baseId}-focus`}>Phone crop: part of the photo to keep</label>
            <input
              id={`${baseId}-focus`}
              type="range"
              className="adm-range"
              min={0}
              max={100}
              step={5}
              value={hero.image_mobile_focus}
              onChange={(e) => set('image_mobile_focus', Number(e.target.value))}
              aria-describedby={`${baseId}-focus-help`}
              aria-valuetext={`${hero.image_mobile_focus}% from the left`}
            />
            <span className="adm-help" id={`${baseId}-focus-help`}>
              Without a phone image, phones show a portrait crop of the hero image. Slide towards the main subject (now {hero.image_mobile_focus}% from the
              left); check it with “Phone” in the preview.
            </span>
            <FieldError id={`${baseId}-focus-err`} text={errors.image_mobile_focus} />
          </div>
        ) : null}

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
