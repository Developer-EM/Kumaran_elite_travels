import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { ENQUIRY_COLUMNS, enquiryDetailRows, phoneDigits, type EnquiryRow } from '@/lib/admin/enquiries';

export const metadata: Metadata = { title: 'Enquiry' };

type Params = Promise<{ id: string }>;

export default async function EnquiryDetail({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { db } = await requireAdmin();
  const { data, error } = await db.from('enquiries').select(ENQUIRY_COLUMNS).eq('id', id).maybeSingle();
  if (error) {
    return (
      <div className="adm-flash adm-flash--err" role="alert">
        Could not load the enquiry: {error.message}
      </div>
    );
  }
  if (!data) notFound();
  const r = data as unknown as EnquiryRow;
  const digits = phoneDigits(r.phone);

  return (
    <>
      <div className="adm-head">
        <div>
          <p className="adm-muted">
            <Link href="/admin/enquiries">← All enquiries</Link>
          </p>
          <h1>{r.name || 'Enquiry'}</h1>
          <p className="adm-muted">{r.service ?? 'Enquiry'}</p>
        </div>
        <div className="adm-row-actions">
          <a href={`tel:+${digits}`} className="adm-btn adm-btn--ghost">
            Call
          </a>
          <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" className="adm-btn">
            WhatsApp
          </a>
        </div>
      </div>
      <div className="adm-table-wrap adm-card" style={{ padding: 0 }}>
        <table className="adm-table">
          <tbody>
            {enquiryDetailRows(r).map(([label, value]) => (
              <tr key={label}>
                <th scope="row" style={{ width: '30%' }}>
                  {label}
                </th>
                <td style={{ whiteSpace: 'pre-line' }}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
