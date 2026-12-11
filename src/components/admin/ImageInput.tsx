'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { uploadImage } from '@/lib/admin/actions';
import { prepareImage } from './prepare-image';
import { thumbUrl } from '@/lib/thumb';

interface Props {
  id: string;
  name: string;
  defaultValue: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const LONG_URL = 60;

/** Image URL input with an upload button (uploads to Supabase Storage through a server action). */
export function ImageInput({ id, name, defaultValue, ...aria }: Props) {
  const [url, setUrl] = useState(defaultValue);
  const [error, setError] = useState('');
  // The URL field is shown for short URLs (and when it has an error); long ones collapse to "Show URL".
  const [showUrl, setShowUrl] = useState(() => defaultValue.length <= LONG_URL || aria['aria-invalid'] === true);
  const [pending, start] = useTransition();
  const uploaded = useRef(false);

  // After an upload has rendered, tell form listeners (the live preview) that the value changed.
  useEffect(() => {
    if (!uploaded.current) return;
    uploaded.current = false;
    document.getElementById(id)?.dispatchEvent(new Event('change', { bubbles: true }));
  }, [url, id]);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    start(async () => {
      try {
        const body = new FormData();
        body.set('file', await prepareImage(file));
        const result = await uploadImage(body);
        if (result.error || !result.url) setError(result.error ?? 'Upload failed.');
        else {
          uploaded.current = true;
          setUrl(result.url);
          if (result.url.length > LONG_URL) setShowUrl(false);
        }
      } catch {
        setError('Upload failed. Check the file and try again.');
      }
    });
  }

  return (
    <div className="adm-image adm-image--stack">
      <div className="adm-image-top">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img className="adm-thumb" src={thumbUrl(url)} alt="" decoding="async" /> : <span className="adm-thumb" aria-hidden="true" />}
        <div className="adm-image-side">
          <label className={`adm-btn adm-btn--ghost adm-btn--sm${pending ? ' is-busy' : ''}`}>
            {pending ? 'Uploading…' : 'Upload image'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={onFile} disabled={pending} hidden />
          </label>
          <span className="adm-help">JPEG, PNG, WebP or AVIF · up to 5 MB (large photos are resized automatically).</span>
          {url && (url.length > LONG_URL || !showUrl) ? (
            <button type="button" className="adm-link-btn adm-image-toggle" aria-expanded={showUrl} aria-controls={`${id}-url`} onClick={() => setShowUrl((v) => !v)}>
              {showUrl ? 'Hide URL' : 'Show URL'}
            </button>
          ) : null}
        </div>
      </div>
      {/* Long URLs are collapsed (the input stays in the form, so it is still saved). */}
      <div id={`${id}-url`} className="adm-image-url" hidden={!showUrl && !!url}>
        <input id={id} name={name} className="adm-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/assets/… or uploaded image URL" {...aria} />
      </div>
      {!showUrl && url ? (
        <span className="adm-image-name" title={url}>
          {url}
        </span>
      ) : null}
      {error ? (
        <span className="adm-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
