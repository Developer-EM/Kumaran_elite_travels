'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from './ConfirmDialog';
import { ToastRegion, useToast } from './Toast';
import { deleteEnquiries } from './delete-enquiries';

/** One enquiry as the list shows it (formatted on the server, so server and browser agree). */
export interface EnquiryListItem {
  id: string;
  name: string;
  phone: string;
  tel: string;
  receivedIso: string;
  receivedDate: string;
  receivedTime: string;
  service: string;
  source: string;
  sourceLabel: string;
  travelDate: string;
  route: string;
  travellers: string;
  contactBy: string;
}

const FADE_MS = 250;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * /admin/enquiries: the table (cards below 900 px), row and bulk delete with a confirmation, and
 * the page links. Deleting fades the rows out, then the server list is fetched again (no full
 * reload) so the page fills up from the next one; an emptied last page goes to the page before.
 */
export function EnquiriesList({ rows, total, page, perPage, flash }: { rows: EnquiryListItem[]; total: number; page: number; perPage: number; flash?: string }) {
  const router = useRouter();
  const { toast, setToast, close } = useToast();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [fading, setFading] = useState<Set<string>>(() => new Set());
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [confirm, setConfirm] = useState<{ ids: string[]; title: string; message: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // "Enquiry deleted" after deleting from an enquiry's own page (?deleted=1), then tidy the URL.
  useEffect(() => {
    if (!flash) return;
    setToast({ ok: true, text: flash });
    router.replace(page > 1 ? `/admin/enquiries?page=${page}` : '/admin/enquiries', { scroll: false });
  }, [flash, page, router, setToast]);

  const visible = rows.filter((r) => !removed.has(r.id));
  const shownTotal = Math.max(0, total - rows.filter((r) => removed.has(r.id)).length);
  const pages = Math.max(1, Math.ceil(shownTotal / perPage));
  const allOnPage = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const someOnPage = visible.some((r) => selected.has(r.id));
  const count = [...selected].filter((id) => visible.some((r) => r.id === id)).length;

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
  const toggleAll = (on: boolean) => setSelected(on ? new Set(visible.map((r) => r.id)) : new Set());

  const askOne = (r: EnquiryListItem) =>
    setConfirm({ ids: [r.id], title: 'Delete enquiry?', message: `Delete this enquiry from ${r.name || 'this customer'}? This cannot be undone.`, label: 'Delete' });
  const askSelected = () => {
    const ids = visible.filter((r) => selected.has(r.id)).map((r) => r.id);
    if (!ids.length) return;
    if (ids.length === 1) return askOne(visible.find((r) => r.id === ids[0])!);
    setConfirm({ ids, title: 'Delete enquiries?', message: `Delete ${ids.length} enquiries? This cannot be undone.`, label: `Delete ${ids.length}` });
  };

  const run = useCallback(async () => {
    if (!confirm) return;
    setBusy(true);
    const result = await deleteEnquiries(confirm.ids);
    setBusy(false);
    setConfirm(null);
    setToast({ ok: result.ok, text: result.message });
    if (!result.gone.length) return;
    const gone = new Set(result.gone);
    setFading((f) => new Set([...f, ...gone]));
    setSelected((s) => new Set([...s].filter((id) => !gone.has(id))));
    await new Promise((r) => setTimeout(r, reducedMotion() ? 0 : FADE_MS));
    // The focused Delete button (row or bulk bar) is about to go: keep the focus on the list.
    if ((document.activeElement as HTMLElement | null)?.closest('tr.is-removing, .adm-enq-bulk')) listRef.current?.focus();
    setRemoved((x) => new Set([...x, ...gone]));
    const left = rows.filter((r) => !removed.has(r.id) && !gone.has(r.id)).length;
    if (left === 0 && page > 1) router.replace(`/admin/enquiries?page=${page - 1}`, { scroll: false });
    else router.refresh();
  }, [confirm, page, removed, router, rows, setToast]);

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Enquiries</h1>
          <p className="adm-muted">
            Sent from the website&apos;s &ldquo;Plan Your Journey&rdquo; form and the Booking page, newest first{shownTotal ? ` (${shownTotal} in all)` : ''}.
          </p>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="adm-card adm-empty">
          <p>No enquiries yet.</p>
        </div>
      ) : (
        <div className="adm-enq" ref={listRef} tabIndex={-1}>
          <div className="adm-enq-toolbar">
            <label className="adm-check">
              <input type="checkbox" checked={allOnPage} ref={(el) => void (el && (el.indeterminate = someOnPage && !allOnPage))} onChange={(e) => toggleAll(e.target.checked)} />
              Select all on this page
            </label>
          </div>
          {count > 0 ? (
            <div className="adm-enq-bulk" role="region" aria-label="Selected enquiries">
              <strong aria-live="polite">{count} selected</strong>
              <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={askSelected}>
                Delete selected
              </button>
              <button type="button" className="adm-link-btn" onClick={() => setSelected(new Set())}>
                Clear selection
              </button>
            </div>
          ) : null}
          <div className="adm-table-wrap adm-card adm-enq-wrap">
            <table className="adm-table adm-enq-table">
              <colgroup>
                <col className="adm-enq-c-chk" />
                <col className="adm-enq-c-received" />
                <col className="adm-enq-c-name" />
                <col className="adm-enq-c-phone" />
                <col className="adm-enq-c-service" />
                <col className="adm-enq-c-date" />
                <col />
                <col className="adm-enq-c-travellers" />
                <col className="adm-enq-c-contact" />
                <col className="adm-enq-c-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="adm-enq-chk">
                    <input
                      type="checkbox"
                      aria-label="Select all enquiries on this page"
                      checked={allOnPage}
                      ref={(el) => void (el && (el.indeterminate = someOnPage && !allOnPage))}
                      onChange={(e) => toggleAll(e.target.checked)}
                    />
                  </th>
                  <th scope="col">Received</th>
                  <th scope="col">Name</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Service</th>
                  <th scope="col">Travel date</th>
                  <th scope="col">Route / destination</th>
                  <th scope="col">Travellers</th>
                  <th scope="col">Contact by</th>
                  <th scope="col" className="adm-enq-actions">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className={fading.has(r.id) ? 'is-removing' : undefined} aria-selected={selected.has(r.id) || undefined}>
                    <td className="adm-enq-chk">
                      <label>
                        <input type="checkbox" checked={selected.has(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} aria-label={`Select the enquiry from ${r.name || 'no name'}`} />
                      </label>
                    </td>
                    <td className="adm-enq-received" data-label="Received">
                      <time dateTime={r.receivedIso}>
                        <span className="adm-enq-nowrap">{r.receivedDate}</span>
                        <span className="adm-enq-time">{r.receivedTime}</span>
                      </time>
                    </td>
                    <td className="adm-enq-name" data-label="Name">
                      <Link href={`/admin/enquiries/${r.id}`} className="adm-enq-clamp" title={r.name}>
                        {r.name || '(no name)'}
                      </Link>
                    </td>
                    <td data-label="Phone">
                      <a href={`tel:+${r.tel}`} className="adm-enq-nowrap">
                        {r.phone}
                      </a>
                    </td>
                    <td data-label="Service">
                      <div>
                        <span className="adm-enq-clamp" title={r.service}>
                          {r.service}
                        </span>
                        <span className={`adm-badge adm-enq-src adm-enq-src--${r.source}${r.source === 'booking' ? ' adm-badge--on' : ' adm-badge--off'}`}>{r.sourceLabel}</span>
                      </div>
                    </td>
                    <td data-label="Travel date">
                      <span className="adm-enq-nowrap">{r.travelDate}</span>
                    </td>
                    <td data-label="Route / destination">
                      <span className="adm-enq-clamp" title={r.route}>
                        {r.route}
                      </span>
                    </td>
                    <td data-label="Travellers">{r.travellers}</td>
                    <td data-label="Contact by">
                      <span className="adm-enq-nowrap">{r.contactBy}</span>
                    </td>
                    <td className="adm-enq-actions">
                      <div className="adm-enq-buttons">
                        <Link href={`/admin/enquiries/${r.id}`} className="adm-btn adm-btn--ghost adm-btn--sm" aria-label={`View the enquiry from ${r.name || 'no name'}`}>
                          View
                        </Link>
                        <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => askOne(r)} aria-label={`Delete the enquiry from ${r.name || 'no name'}`}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pages > 1 ? (
        <nav className="adm-enq-pages" aria-label="Enquiry pages">
          {page > 1 ? (
            <Link href={`/admin/enquiries?page=${page - 1}`} className="adm-btn adm-btn--ghost adm-btn--sm">
              ← Previous
            </Link>
          ) : (
            <span className="adm-btn adm-btn--ghost adm-btn--sm" aria-disabled="true">
              ← Previous
            </span>
          )}
          <span className="adm-muted">
            Page {page} of {pages} · {shownTotal} enquiries
          </span>
          {page < pages ? (
            <Link href={`/admin/enquiries?page=${page + 1}`} className="adm-btn adm-btn--ghost adm-btn--sm">
              Next →
            </Link>
          ) : (
            <span className="adm-btn adm-btn--ghost adm-btn--sm" aria-disabled="true">
              Next →
            </span>
          )}
        </nav>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
        confirmLabel={confirm?.label ?? 'Delete'}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={run}
        fallbackFocus={() => listRef.current ?? document.querySelector('h1')}
      />
      <ToastRegion toast={toast} onClose={close} />
    </>
  );
}
