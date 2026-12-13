'use client';
/**
 * Inputs for lists in the admin forms (fields of kind list, rows and images in lib/admin/fields.ts).
 * Each value is submitted as repeated form fields, in order:
 *   list   → <name> once per item,
 *   rows   → <name>.<key> once per row for every column (hidden columns too, so icons stay with their row),
 *   images → <name> once per photo URL.
 */
import { useRef, useState, useTransition } from 'react';
import type { RowKey } from '@/lib/admin/fields';
import { uploadImage } from '@/lib/admin/actions';
import { prepareImage } from './prepare-image';
import { thumbUrl } from '@/lib/thumb';

let seq = 0;
const newKey = () => `r${++seq}`;
const parse = <T,>(json: string, fallback: T): T => {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? (v as T) : fallback;
  } catch {
    return fallback;
  }
};

interface ListProps {
  id: string;
  name: string;
  label: string;
  value: string;
  multiline?: boolean;
  addLabel?: string;
  max?: number;
  describedBy?: string;
  invalid?: boolean;
}

/** A list of texts: one input per item, "Remove" on each, "Add" below. */
export function ListInput({ id, name, label, value, multiline, addLabel = 'Add', max, describedBy, invalid }: ListProps) {
  const [items, setItems] = useState(() => parse<string[]>(value, []).map((text) => ({ key: newKey(), text })));
  const list = useRef<HTMLUListElement>(null);

  function add() {
    setItems((xs) => [...xs, { key: newKey(), text: '' }]);
    // Focus the new, empty input once it is rendered.
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('li:last-child input, li:last-child textarea')?.focus());
  }
  function remove(i: number) {
    setItems((xs) => xs.filter((_, j) => j !== i));
  }

  return (
    <div className="adm-list" id={id} aria-describedby={describedBy}>
      {items.length ? (
        <ul className="adm-list-items" ref={list}>
          {items.map((it, i) => (
            <li key={it.key} className="adm-list-row">
              {multiline ? (
                <textarea
                  className="adm-input"
                  name={name}
                  rows={3}
                  value={it.text}
                  maxLength={max}
                  aria-label={`${label} ${i + 1}`}
                  aria-invalid={invalid || undefined}
                  onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
              ) : (
                <input
                  className="adm-input"
                  name={name}
                  value={it.text}
                  maxLength={max}
                  aria-label={`${label} ${i + 1}`}
                  aria-invalid={invalid || undefined}
                  onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                />
              )}
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm adm-list-remove" onClick={() => remove(i)} aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="adm-list-items" ref={list} hidden />
      )}
      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm adm-list-add" onClick={add}>
        + {addLabel}
      </button>
    </div>
  );
}

interface RowsProps {
  id: string;
  name: string;
  label: string;
  value: string;
  keys: RowKey[];
  addLabel?: string;
  describedBy?: string;
  invalid?: boolean;
}

/** A list of small groups of inputs (e.g. Day / Title / Description), Add / Remove per row. */
export function RowsInput({ id, name, label, value, keys, addLabel = 'Add', describedBy, invalid }: RowsProps) {
  const [rows, setRows] = useState(() => parse<Record<string, string>[]>(value, []).map((r) => ({ key: newKey(), values: r })));
  const list = useRef<HTMLOListElement>(null);
  const visible = keys.filter((k) => !k.hidden);

  function add() {
    setRows((xs) => {
      const values: Record<string, string> = {};
      for (const k of keys) values[k.key] = k.hidden ? (k.default ?? '') : '';
      // A numbered column (the day) continues from the last row.
      for (const k of keys)
        if (k.number && !k.hidden) {
          const last = Number(xs[xs.length - 1]?.values[k.key]);
          values[k.key] = String(Number.isFinite(last) && last > 0 ? last + 1 : xs.length + 1);
        }
      return [...xs, { key: newKey(), values }];
    });
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('li:last-child .adm-rows-first')?.focus());
  }
  const set = (i: number, key: string, v: string) => setRows((xs) => xs.map((x, j) => (j === i ? { ...x, values: { ...x.values, [key]: v } } : x)));

  return (
    <div className="adm-list" id={id} aria-describedby={describedBy}>
      <ol className="adm-rows" ref={list} hidden={!rows.length}>
        {rows.map((r, i) => (
          <li key={r.key} className="adm-rows-item">
            <div className="adm-rows-head">
              <span className="adm-rows-num">
                {label} {i + 1}
              </span>
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setRows((xs) => xs.filter((_, j) => j !== i))} aria-label={`Remove ${label.toLowerCase()} ${i + 1}`}>
                Remove
              </button>
            </div>
            {keys
              .filter((k) => k.hidden)
              .map((k) => (
                <input key={k.key} type="hidden" name={`${name}.${k.key}`} value={r.values[k.key] ?? ''} />
              ))}
            <div className="adm-rows-fields">
              {visible.map((k, c) => {
                const fid = `${id}-${i}-${k.key}`;
                const common = {
                  id: fid,
                  name: `${name}.${k.key}`,
                  value: r.values[k.key] ?? '',
                  placeholder: k.placeholder,
                  className: `adm-input${c === 0 ? ' adm-rows-first' : ''}`,
                  'aria-invalid': invalid || undefined,
                };
                return (
                  <div key={k.key} className={`adm-field${k.narrow ? ' adm-rows-narrow' : ''}${k.multiline ? ' adm-rows-wide' : ''}`}>
                    <label htmlFor={fid}>
                      {k.label}
                      {k.optional || k.digitsFrom ? <span className="adm-need adm-need--opt">Optional</span> : null}
                    </label>
                    {k.multiline ? (
                      <textarea {...common} rows={3} onChange={(e) => set(i, k.key, e.target.value)} />
                    ) : (
                      <input {...common} inputMode={k.number ? 'numeric' : undefined} onChange={(e) => set(i, k.key, e.target.value)} />
                    )}
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm adm-list-add" onClick={add}>
        + {addLabel}
      </button>
    </div>
  );
}

interface ImagesProps {
  id: string;
  name: string;
  label: string;
  value: string;
  describedBy?: string;
}

/** Several photos: pick one or more files (uploaded one after another), Remove on each. */
export function ImagesInput({ id, name, label, value, describedBy }: ImagesProps) {
  const [urls, setUrls] = useState(() => parse<string[]>(value, []).filter(Boolean));
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [pending, start] = useTransition();

  function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    setError('');
    start(async () => {
      const failed: string[] = [];
      for (const [i, file] of files.entries()) {
        setProgress(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : 'Uploading…');
        try {
          const body = new FormData();
          body.set('file', await prepareImage(file));
          const result = await uploadImage(body);
          if (result.url) setUrls((xs) => [...xs, result.url!]);
          else failed.push(`${file.name}: ${result.error ?? 'upload failed'}`);
        } catch {
          failed.push(`${file.name}: upload failed`);
        }
      }
      setProgress('');
      if (failed.length) setError(`Some photos could not be uploaded. ${failed.join(' · ')}`);
    });
  }

  return (
    <div className="adm-list" id={id} aria-describedby={describedBy}>
      {urls.map((u) => (
        <input key={u} type="hidden" name={name} value={u} />
      ))}
      {urls.length ? (
        <ul className="adm-photos" aria-label={label}>
          {urls.map((u, i) => (
            <li key={u} className="adm-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbUrl(u)} alt={`${label} ${i + 1}`} decoding="async" />
              <button type="button" className="adm-btn adm-btn--ghost adm-btn--sm" onClick={() => setUrls((xs) => xs.filter((x) => x !== u))} aria-label={`Remove photo ${i + 1}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <label className={`adm-btn adm-btn--ghost adm-btn--sm adm-list-add${pending ? ' is-busy' : ''}`}>
        {pending ? progress || 'Uploading…' : '+ Add photos'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={onFiles} disabled={pending} hidden />
      </label>
      <span className="adm-help">You can choose several photos at once. JPEG, PNG, WebP or AVIF, up to 5 MB each.</span>
      {error ? (
        <span className="adm-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
