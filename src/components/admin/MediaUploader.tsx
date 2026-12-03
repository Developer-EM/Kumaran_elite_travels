'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { uploadImage } from '@/lib/admin/actions';
import { prepareImage } from './prepare-image';

export function MediaUploader() {
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null);
    start(async () => {
      try {
        const body = new FormData();
        body.set('file', await prepareImage(file));
        const result = await uploadImage(body);
        if (result.error || !result.url) setMessage({ ok: false, text: result.error ?? 'Upload failed.' });
        else {
          setMessage({ ok: true, text: `Uploaded: ${result.url}` });
          router.refresh();
        }
      } catch {
        setMessage({ ok: false, text: 'Upload failed. Check the file and try again.' });
      }
    });
  }

  return (
    <div>
      <label className="adm-btn">
        {pending ? 'Uploading…' : 'Upload an image'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={onFile} disabled={pending} hidden />
      </label>{' '}
      <span className="adm-help">JPEG, PNG, WebP or AVIF · up to 5 MB.</span>
      {message ? (
        <div className={`adm-flash ${message.ok ? 'adm-flash--ok' : 'adm-flash--err'}`} role={message.ok ? 'status' : 'alert'} style={{ marginTop: 12, marginBottom: 0, wordBreak: 'break-all' }}>
          {message.text}
        </div>
      ) : null}
    </div>
  );
}
