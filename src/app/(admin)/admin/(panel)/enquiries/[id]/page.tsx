import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import { ENQUIRY_COLUMNS, SOURCE_BADGES, enquiryDetailRows, intlPhoneDigits, isEnquiryId, whatsappLink, type EnquiryRow } from '@/lib/admin/enquiries';
import { EnquiryDeleteButton } from '@/components/admin/EnquiryDeleteButton';

export const metadata: Metadata = { title: 'Enquiry' };

type Params = Promise<{ id: string }>;

export default async function EnquiryDetail({ params }: { params: Params }) {
  const { id } = await params;
  if (!isEnquiryId(id)) notFound();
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

  return (
    <>
      <div className="adm-head">
        <div>
          <p className="adm-muted">
            <Link href="/admin/enquiries">← All enquiries</Link>
          </p>
          <h1>{r.name || 'Enquiry'}</h1>
          <p className="adm-muted">
            {r.service ?? 'Enquiry'}{' '}
            <span className={`adm-badge ${r.source === 'booking' ? 'adm-badge--on' : 'adm-badge--off'}`}>{SOURCE_BADGES[r.source] ?? r.source}</span>
          </p>
        </div>
        <div className="adm-row-actions">
          <a href={`tel:+${intlPhoneDigits(r.phone)}`} className="adm-btn adm-btn--ghost">
            Call
          </a>
          <a href={whatsappLink(r)} target="_blank" rel="noopener noreferrer" className="adm-btn">
            WhatsApp
          </a>
          <EnquiryDeleteButton id={r.id} name={r.name} />
        </div>
      </div>
      <div className="adm-table-wrap adm-card adm-enq-detail" style={{ padding: 0 }}>
        <table className="adm-table">
          <tbody>
            {enquiryDetailRows(r).map(([label, value]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>
                  {label === 'Phone' ? (
                    <a href={`tel:+${intlPhoneDigits(r.phone)}`} className="adm-enq-nowrap">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
