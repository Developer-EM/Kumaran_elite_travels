import Link from 'next/link';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import {
  ENQUIRIES_PER_PAGE,
  ENQUIRY_COLUMNS,
  formatDate,
  formatReceived,
  phoneDigits,
  routeOf,
  travellersOf,
  type EnquiryRow,
} from '@/lib/admin/enquiries';

export const metadata: Metadata = { title: 'Enquiries' };

type Search = Promise<{ page?: string }>;

export default async function EnquiriesList({ searchParams }: { searchParams: Search }) {
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Math.floor(Number(pageParam)) || 1);
  const from = (page - 1) * ENQUIRIES_PER_PAGE;
  const { db } = await requireAdmin();
  const { data, error, count } = await db
    .from('enquiries')
    .select(ENQUIRY_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + ENQUIRIES_PER_PAGE - 1);
  const rows = (data ?? []) as unknown as EnquiryRow[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / ENQUIRIES_PER_PAGE));

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Enquiries</h1>
          <p className="adm-muted">
            Sent from the website&apos;s &ldquo;Plan Your Journey&rdquo; form and the Booking page (marked Booking), newest first{total ? ` (${total} in all)` : ''}.
          </p>
        </div>
      </div>
      {error ? (
        <div className="adm-flash adm-flash--err" role="alert">
          Could not load enquiries: {error.message}
        </div>
      ) : rows.length === 0 ? (
        <div className="adm-card adm-empty">
          <p>No enquiries yet.</p>
        </div>
      ) : (
        <div className="adm-table-wrap adm-card" style={{ padding: 0 }}>
          <table className="adm-table">
            <thead>
              <tr>
                <th scope="col">Received</th>
                <th scope="col">Name</th>
                <th scope="col">Phone</th>
                <th scope="col">Service</th>
                <th scope="col">Travel date</th>
                <th scope="col">Route / destination</th>
                <th scope="col">Travellers</th>
                <th scope="col">Contact by</th>
                <th scope="col">
                  <span className="adm-muted">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{formatReceived(r.created_at)}</td>
                  <td>
                    <Link href={`/admin/enquiries/${r.id}`}>{r.name || '(no name)'}</Link>
                  </td>
                  <td>
                    <a href={`tel:+${phoneDigits(r.phone)}`}>{r.phone}</a>
                  </td>
                  <td>
                    {r.service ?? ''}
                    {r.source === 'booking' ? (
                      <>
                        {' '}
                        <span className="adm-badge adm-badge--on">Booking</span>
                      </>
                    ) : null}
                  </td>
                  <td>{formatDate(r.travel_date)}</td>
                  <td>{routeOf(r)}</td>
                  <td>{travellersOf(r)}</td>
                  <td>{String(r.details?.contact_method ?? '')}</td>
                  <td>
                    <div className="adm-row-actions">
                      <Link href={`/admin/enquiries/${r.id}`} className="adm-btn adm-btn--ghost adm-btn--sm">
                        View
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <nav className="adm-row-actions" aria-label="Enquiry pages" style={{ marginTop: 16 }}>
          {page > 1 ? (
            <Link href={`/admin/enquiries?page=${page - 1}`} className="adm-btn adm-btn--ghost adm-btn--sm">
              ← Newer
            </Link>
          ) : null}
          <span className="adm-muted">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={`/admin/enquiries?page=${page + 1}`} className="adm-btn adm-btn--ghost adm-btn--sm">
              Older →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
