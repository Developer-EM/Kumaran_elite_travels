import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/admin/auth';
import {
  ENQUIRIES_PER_PAGE,
  ENQUIRY_COLUMNS,
  SOURCE_BADGES,
  formatDate,
  intlPhoneDigits,
  receivedParts,
  routeOf,
  travellersOf,
  type EnquiryRow,
} from '@/lib/admin/enquiries';
import { EnquiriesList, type EnquiryListItem } from '@/components/admin/EnquiriesList';

export const metadata: Metadata = { title: 'Enquiries' };

type Search = Promise<{ page?: string; deleted?: string }>;

export default async function EnquiriesPage({ searchParams }: { searchParams: Search }) {
  const { page: pageParam, deleted } = await searchParams;
  const page = Math.max(1, Math.floor(Number(pageParam)) || 1);
  const from = (page - 1) * ENQUIRIES_PER_PAGE;
  const { db } = await requireAdmin();
  const { data, error, count } = await db
    .from('enquiries')
    .select(ENQUIRY_COLUMNS, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, from + ENQUIRIES_PER_PAGE - 1);

  if (error) {
    return (
      <>
        <div className="adm-head">
          <div>
            <h1>Enquiries</h1>
          </div>
        </div>
        <div className="adm-flash adm-flash--err" role="alert">
          Could not load enquiries: {error.message}
        </div>
      </>
    );
  }

  const rows = (data ?? []) as unknown as EnquiryRow[];
  const total = count ?? 0;
  // Past the last page (e.g. after deletes): show the last page that has enquiries.
  if (!rows.length && page > 1 && total > 0) redirect(`/admin/enquiries?page=${Math.ceil(total / ENQUIRIES_PER_PAGE)}`);

  const items: EnquiryListItem[] = rows.map((r) => {
    const received = receivedParts(r.created_at);
    return {
      id: r.id,
      name: r.name ?? '',
      phone: r.phone ?? '',
      tel: intlPhoneDigits(r.phone),
      receivedIso: r.created_at,
      receivedDate: received.date,
      receivedTime: received.time,
      service: r.service ?? '',
      source: r.source,
      sourceLabel: SOURCE_BADGES[r.source] ?? r.source,
      travelDate: formatDate(r.travel_date),
      route: routeOf(r),
      travellers: travellersOf(r),
      contactBy: String(r.details?.contact_method ?? ''),
    };
  });

  return <EnquiriesList key={page} rows={items} total={total} page={page} perPage={ENQUIRIES_PER_PAGE} flash={deleted ? 'Enquiry deleted' : undefined} />;
}
