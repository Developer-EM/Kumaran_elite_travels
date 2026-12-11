'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';

const DEVICES = [
  { label: 'Phone', width: 375 },
  { label: 'Tablet', width: 768 },
  { label: 'Desktop', width: 1440 },
];
const FRAME_HEIGHT = 720;

/**
 * Renders the real public page (same templates and CSS) from the form's unsaved values.
 * The form is POSTed to an admin-only route that returns HTML; it is shown via srcdoc, so the
 * preview never changes the live site.
 *
 * Lazy: nothing is rendered until the preview is on screen. While it is scrolled out of view, edits
 * are only noted, and one refresh follows when it comes back. Edits are debounced (500 ms).
 */
export function LivePreview({
  formRef,
  url,
  version,
  title = 'Home page preview',
}: {
  formRef: RefObject<HTMLFormElement | null>;
  url: string;
  version: number;
  title?: string;
}) {
  const [html, setHtml] = useState('');
  const [status, setStatus] = useState('The preview loads when it is on screen.');
  const [device, setDevice] = useState(1440);
  const [box, setBox] = useState(600);
  const [visible, setVisible] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef('');

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox(el.clientWidth));
    ro.observe(el);
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '200px' });
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  useEffect(() => {
    const form = formRef.current;
    if (!form || !visible) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const body = new FormData(form);
        // Nothing changed since the last render (e.g. scrolled away and back): keep it.
        const key = url + JSON.stringify([...body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : v.name]));
        if (key === sentRef.current) return;
        controller?.abort();
        controller = new AbortController();
        setStatus('Updating…');
        try {
          const res = await fetch(url, { method: 'POST', body, signal: controller.signal });
          if (!res.ok) throw new Error(String(res.status));
          sentRef.current = key;
          setHtml(await res.text());
          setStatus('Preview of unsaved changes — not live until you save.');
        } catch (err) {
          if ((err as Error).name !== 'AbortError') setStatus('Preview unavailable.');
        }
      }, 500);
    };
    // On screen: render now (first time, or the edits made while it was out of view), then on each edit.
    refresh();
    form.addEventListener('input', refresh);
    form.addEventListener('change', refresh);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      form.removeEventListener('input', refresh);
      form.removeEventListener('change', refresh);
    };
  }, [formRef, url, version, visible]);

  const scale = Math.min(1, box / device);
  return (
    <aside className="adm-preview" aria-label="Live preview">
      <div className="adm-preview-bar">
        <strong>Live preview</strong>
        {DEVICES.map((d) => (
          <button
            key={d.width}
            type="button"
            className={`adm-btn adm-btn--sm ${device === d.width ? '' : 'adm-btn--ghost'}`}
            aria-pressed={device === d.width}
            onClick={() => setDevice(d.width)}
          >
            {d.label}
          </button>
        ))}
      </div>
      <div ref={boxRef} className="adm-preview-frame" style={{ height: FRAME_HEIGHT * scale }}>
        <iframe
          title={title}
          srcDoc={html}
          sandbox="allow-scripts"
          style={{ width: device, height: FRAME_HEIGHT, transform: `scale(${scale})` }}
        />
      </div>
      <p className="adm-preview-status" aria-live="polite">
        {status}
      </p>
    </aside>
  );
}
