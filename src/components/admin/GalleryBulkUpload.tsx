'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BULK_ACCEPT, BULK_MAX_FILES, BULK_ORDER_STEP, rejectReason, titleFromFilename } from '@/lib/gallery-bulk';
import { prepareImage } from './prepare-image';
import { ToastRegion, useToast } from './Toast';

type Status = 'queued' | 'uploading' | 'creating' | 'done' | 'failed';
interface Row {
  key: string;
  file: File;
  preview: string;
  title: string;
  category: string;
  published: boolean;
  featured: boolean;
  order: number;
  status: Status;
  progress: number;
  error?: string;
  /** Set once the file is stored: a retry then only creates the item (no second upload). */
  url?: string;
  /** Set once the item exists: the row is finished and never sent again. */
  itemId?: string;
}
interface Rejected {
  name: string;
  reason: string;
}

const CONCURRENCY = 3;
const UPLOAD_URL = '/api/admin/gallery-bulk/upload';
const CREATE_URL = '/api/admin/gallery-bulk';

class Aborted extends Error {}

/** Uploads one prepared file with progress (XHR: fetch cannot report upload progress). */
function uploadWithProgress(file: File, onProgress: (fraction: number) => void, register: (abort: () => void) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    register(() => xhr.abort());
    xhr.open('POST', UPLOAD_URL);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      const data = (xhr.response ?? {}) as { ok?: boolean; url?: string; error?: string };
      if (xhr.status === 401) reject(new Error('Your session has expired. Sign in again, then retry.'));
      else if (xhr.status >= 200 && xhr.status < 300 && data.ok && data.url) resolve(data.url);
      else reject(new Error(data.error ?? `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('Could not reach the server.'));
    xhr.onabort = () => reject(new Aborted());
    const body = new FormData();
    body.set('file', file);
    xhr.send(body);
  });
}

/**
 * Gallery: upload up to 20 photos at once. Each file is checked in the browser (type, 5 MB, name
 * already in the list, batch limit), resized like the single upload, sent on its own (3 at a
 * time) and only then turned into a gallery item, so a failed upload never leaves an empty item.
 */
export function GalleryBulkUpload({ nextOrder, categories }: { nextOrder: number; categories: string[] }) {
  const id = useId();
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const rowsRef = useRef<Row[]>([]);
  const [rejected, setRejected] = useState<Rejected[]>([]);
  const [running, setRunning] = useState(false);
  const [batchSize, setBatchSize] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [defaults, setDefaults] = useState({ category: '', published: false, featured: false });
  const [announce, setAnnounce] = useState('');
  const { toast, setToast, close } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);
  const aborts = useRef(new Map<string, () => void>());

  const commit = useCallback((next: Row[]) => {
    rowsRef.current = next;
    setRows(next);
  }, []);
  const update = useCallback(
    (key: string, patch: Partial<Row>) => commit(rowsRef.current.map((r) => (r.key === key ? { ...r, ...patch } : r))),
    [commit],
  );

  // Free the preview images when the panel goes away.
  useEffect(() => () => rowsRef.current.forEach((r) => URL.revokeObjectURL(r.preview)), []);

  function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length) return;
    const pending = rowsRef.current.filter((r) => r.status !== 'done');
    const names = new Set(pending.map((r) => r.file.name.toLowerCase()));
    let count = pending.length;
    let order = Math.max(nextOrder, ...rowsRef.current.map((r) => r.order + BULK_ORDER_STEP));
    const added: Row[] = [];
    const bad: Rejected[] = [];
    for (const file of files) {
      const reason = rejectReason(file, names, count);
      if (reason) {
        bad.push({ name: file.name, reason });
        continue;
      }
      names.add(file.name.toLowerCase());
      count++;
      added.push({
        key: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        preview: URL.createObjectURL(file),
        title: titleFromFilename(file.name),
        category: defaults.category,
        published: defaults.published,
        featured: defaults.featured,
        order,
        status: 'queued',
        progress: 0,
      });
      order += BULK_ORDER_STEP;
    }
    commit([...rowsRef.current, ...added]);
    setRejected(bad);
    setAnnounce(
      `${added.length} photo${added.length === 1 ? '' : 's'} added to the list${bad.length ? `, ${bad.length} not added` : ''}.`,
    );
  }

  function remove(key: string) {
    const row = rowsRef.current.find((r) => r.key === key);
    if (row) URL.revokeObjectURL(row.preview);
    commit(rowsRef.current.filter((r) => r.key !== key));
  }

  function setDefault<K extends keyof typeof defaults>(k: K, value: (typeof defaults)[K]) {
    setDefaults((d) => ({ ...d, [k]: value }));
    // Applied to every photo not yet added (each row can still be changed afterwards).
    commit(rowsRef.current.map((r) => (r.status === 'done' ? r : { ...r, [k]: value })));
  }

  async function processRow(key: string): Promise<'done' | 'failed' | 'cancelled'> {
    try {
      let row = rowsRef.current.find((r) => r.key === key);
      if (!row) return 'cancelled';
      let url = row.url;
      if (!url) {
        update(key, { status: 'uploading', progress: 0, error: undefined });
        const prepared = await prepareImage(row.file);
        if (cancelRef.current) throw new Aborted();
        url = await uploadWithProgress(
          prepared,
          (f) => update(key, { progress: Math.round(f * 90) }),
          (abort) => aborts.current.set(key, abort),
        );
        update(key, { url });
      }
      row = rowsRef.current.find((r) => r.key === key)!;
      if (!row.itemId) {
        if (cancelRef.current) throw new Aborted();
        update(key, { status: 'creating', progress: 95, error: undefined });
        const controller = new AbortController();
        aborts.current.set(key, () => controller.abort());
        const res = await fetch(CREATE_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            image: url,
            title: row.title,
            category: row.category,
            sort_order: row.order,
            is_published: row.published,
            show_in_home_carousel: row.featured,
          }),
        }).catch((e: Error) => {
          throw e.name === 'AbortError' ? new Aborted() : new Error('Could not reach the server.');
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string; error?: string };
        if (res.status === 401) throw new Error('Your session has expired. Sign in again, then retry.');
        if (!res.ok || !data.ok || !data.id) throw new Error(data.error ?? `Could not add the photo (${res.status}).`);
        update(key, { itemId: data.id });
      }
      update(key, { status: 'done', progress: 100, error: undefined });
      return 'done';
    } catch (e) {
      if (e instanceof Aborted) {
        update(key, { status: 'queued', progress: 0, error: 'Cancelled — not uploaded yet.' });
        return 'cancelled';
      }
      update(key, { status: 'failed', progress: 0, error: (e as Error).message || 'Upload failed.' });
      return 'failed';
    } finally {
      aborts.current.delete(key);
    }
  }

  async function run(keys: string[]) {
    if (running || !keys.length) return;
    cancelRef.current = false;
    setBatchSize(keys.length);
    setRunning(true);
    const queue = [...keys];
    const tally = { done: 0, failed: 0, cancelled: 0 };
    const worker = async () => {
      while (queue.length) {
        const key = queue.shift()!;
        if (cancelRef.current) {
          tally.cancelled++;
          continue;
        }
        tally[await processRow(key)]++;
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setRunning(false);

    const parts = [`${tally.done} added`];
    if (tally.failed) parts.push(`${tally.failed} failed`);
    if (tally.cancelled) parts.push(`${tally.cancelled} cancelled`);
    setToast({ ok: tally.failed === 0 && tally.done > 0, text: `${parts.join(', ')}.${tally.failed ? ' Use Retry on the failed photos.' : ''}` });
    // Finished photos leave the list (their previews are freed); the table shows them now.
    const finished = rowsRef.current.filter((r) => r.status === 'done');
    finished.forEach((r) => URL.revokeObjectURL(r.preview));
    commit(rowsRef.current.filter((r) => r.status !== 'done'));
    if (tally.done) router.refresh();
  }

  function cancelRemaining() {
    cancelRef.current = true;
    aborts.current.forEach((abort) => abort());
  }

  const waiting = rows.filter((r) => r.status === 'queued' || r.status === 'failed');
  const doneCount = rows.filter((r) => r.status === 'done').length;
  const total = batchSize;
  const listId = `${id}-cats`;

  return (
    <div className="adm-card adm-bulk" aria-labelledby={`${id}-title`}>
      <div className="adm-bulk-head">
        <h2 id={`${id}-title`}>Upload multiple photos</h2>
        {!running ? (
          <Link href="/admin/gallery" className="adm-btn adm-btn--ghost adm-btn--sm">
            Close
          </Link>
        ) : null}
      </div>
      <p className="adm-card-help">
        Up to {BULK_MAX_FILES} photos at a time · JPEG, PNG, WebP or AVIF · up to 5 MB each (large photos are resized automatically). Check the titles, then
        upload.
      </p>

      <div
        className={`adm-drop${dragOver ? ' is-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!running) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (!running) addFiles(e.dataTransfer.files);
        }}
      >
        <p className="adm-drop-text">Drag and drop photos here, or</p>
        <button type="button" className="adm-btn" onClick={() => inputRef.current?.click()} disabled={running}>
          Choose photos
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={BULK_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {rejected.length ? (
        <div className="adm-flash adm-flash--err adm-bulk-rejected" role="alert">
          <strong>
            {rejected.length} file{rejected.length === 1 ? ' was' : 's were'} not added:
          </strong>
          <ul>
            {rejected.map((r, i) => (
              <li key={`${r.name}-${i}`}>
                <span className="adm-bulk-name">{r.name}</span> — {r.reason}
              </li>
            ))}
          </ul>
          <button type="button" className="adm-link-btn" onClick={() => setRejected([])}>
            Dismiss
          </button>
        </div>
      ) : null}

      {rows.length ? (
        <>
          <fieldset className="adm-fieldset adm-bulk-defaults" disabled={running}>
            <legend className="adm-legend">For all photos (each can be changed below)</legend>
            <div className="adm-bulk-defaults-grid">
              <div className="adm-field">
                <label htmlFor={`${id}-cat`}>Category</label>
                <input id={`${id}-cat`} className="adm-input" list={listId} maxLength={80} value={defaults.category} placeholder="Optional" onChange={(e) => setDefault('category', e.target.value)} />
              </div>
              <label className="adm-check">
                <input type="checkbox" checked={defaults.published} onChange={(e) => setDefault('published', e.target.checked)} /> Publish immediately
              </label>
              <label className="adm-check">
                <input type="checkbox" checked={defaults.featured} onChange={(e) => setDefault('featured', e.target.checked)} /> Feature on Home page
              </label>
            </div>
          </fieldset>
          <datalist id={listId}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          <ol className="adm-bulk-list" aria-label="Photos to upload">
            {rows.map((r) => {
              const busy = r.status === 'uploading' || r.status === 'creating';
              const locked = busy || r.status === 'done' || running;
              const rid = `${id}-${r.key}`;
              return (
                <li key={r.key} className={`adm-bulk-row is-${r.status}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="adm-bulk-thumb" src={r.preview} alt="" />
                  <div className="adm-bulk-fields">
                    <div className="adm-field">
                      <label htmlFor={`${rid}-t`}>
                        Title <span className="adm-bulk-name">· {r.file.name}</span>
                      </label>
                      <input id={`${rid}-t`} className="adm-input" value={r.title} maxLength={120} disabled={locked} onChange={(e) => update(r.key, { title: e.target.value })} />
                    </div>
                    <div className="adm-bulk-row-opts">
                      <div className="adm-field">
                        <label htmlFor={`${rid}-c`}>Category</label>
                        <input id={`${rid}-c`} className="adm-input" list={listId} maxLength={80} value={r.category} disabled={locked} onChange={(e) => update(r.key, { category: e.target.value })} />
                      </div>
                      <label className="adm-check">
                        <input type="checkbox" checked={r.published} disabled={locked} onChange={(e) => update(r.key, { published: e.target.checked })} /> Publish
                      </label>
                      <label className="adm-check">
                        <input type="checkbox" checked={r.featured} disabled={locked} onChange={(e) => update(r.key, { featured: e.target.checked })} /> Feature
                      </label>
                      <span className="adm-help">Order {r.order}</span>
                    </div>
                  </div>
                  <div className="adm-bulk-status">
                    <span className={`adm-bulk-state adm-bulk-state--${r.status}`}>
                      {r.status === 'queued'
                        ? 'Queued'
                        : r.status === 'uploading'
                          ? 'Uploading…'
                          : r.status === 'creating'
                            ? 'Adding…'
                            : r.status === 'done'
                              ? 'Done'
                              : 'Failed'}
                    </span>
                    {busy || r.status === 'done' ? (
                      <div className="adm-bulk-bar" role="progressbar" aria-label={`Upload of ${r.file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.progress}>
                        <span style={{ width: `${r.progress}%` }} />
                      </div>
                    ) : null}
                    {r.error ? <span className={r.status === 'failed' ? 'adm-error' : 'adm-help'}>{r.error}</span> : null}
                    <div className="adm-row-actions">
                      {r.status === 'failed' ? (
                        <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" disabled={running} onClick={() => run([r.key])}>
                          Retry
                        </button>
                      ) : null}
                      <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" disabled={locked} onClick={() => remove(r.key)} aria-label={`Remove ${r.file.name}`}>
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      ) : null}

      <div className="adm-sr-only" aria-live="polite">
        {announce}
      </div>
      <div className="adm-bulk-progress" aria-live="polite">
        {running ? (
          <>
            <span>
              {doneCount} of {total} uploaded
            </span>
            <div className="adm-bulk-bar adm-bulk-bar--total" role="progressbar" aria-label="Overall progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={doneCount}>
              <span style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} />
            </div>
          </>
        ) : rows.some((r) => r.status === 'failed') ? (
          <span className="adm-error">{rows.filter((r) => r.status === 'failed').length} failed — use Retry, or remove them.</span>
        ) : null}
      </div>

      {rows.length ? (
        <div className="adm-actions">
          {running ? (
            <button type="button" className="adm-btn adm-btn--danger" onClick={cancelRemaining}>
              Cancel remaining
            </button>
          ) : null}
          <button type="button" className="adm-btn" disabled={running || waiting.length === 0} aria-busy={running} onClick={() => run(waiting.map((r) => r.key))}>
            {running ? 'Uploading…' : `Upload ${waiting.length} photo${waiting.length === 1 ? '' : 's'}`}
          </button>
        </div>
      ) : null}
      <ToastRegion toast={toast} onClose={close} />
    </div>
  );
}
