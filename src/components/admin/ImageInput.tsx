'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { uploadImage } from '@/lib/admin/actions';
import { prepareImage } from './prepare-image';

interface Props {
  id: string;
  name: string;
  defaultValue: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/** Image URL input with an upload button (uploads to Supabase Storage through a server action). */
export function ImageInput({ id, name, defaultValue, ...aria }: Props) {
  const [url, setUrl] = useState(defaultValue);
  const [error, setError] = useState('');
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
        }
      } catch {
        setError('Upload failed. Check the file and try again.');
      }
    });
  }

  return (
    <div className="adm-image">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img className="adm-thumb" src={url} alt="" /> : <span className="adm-thumb" aria-hidden="true" />}
      <div>
        <input id={id} name={name} className="adm-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/assets/… or uploaded image URL" {...aria} />
        <div className="adm-image-row">
          <label className="adm-btn adm-btn--ghost adm-btn--sm">
            {pending ? 'Uploading…' : 'Upload image'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={onFile} disabled={pending} hidden />
          </label>
          <span className="adm-help">JPEG, PNG, WebP or AVIF · up to 5 MB (large photos are resized automatically).</span>
        </div>
        {error ? (
          <span className="adm-error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}
