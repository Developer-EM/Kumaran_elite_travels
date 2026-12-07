/**
 * Admin view of public.enquiries (list: /admin/enquiries, one enquiry: /admin/enquiries/[id]).
 * Pure formatting, so it also works for rows saved before the popup stored trip details:
 * every value is optional and unknown `details` keys are still listed.
 */
import { DETAIL_LABELS } from '../enquiry';

export interface EnquiryRow {
  id: string;
  created_at: string;
  source: string;
  name: string;
  phone: string;
  email: string | null;
  service: string | null;
  item: string | null;
  travel_date: string | null;
  passengers: number | null;
  message: string | null;
  details: Record<string, unknown> | null;
}

export const ENQUIRY_COLUMNS = 'id, created_at, source, name, phone, email, service, item, travel_date, passengers, message, details';
export const ENQUIRIES_PER_PAGE = 50;

const SOURCE_LABELS: Record<string, string> = { enquiry: 'Enquiry popup', booking: 'Booking form', contact: 'Contact form' };
/** Kept for the rate limit only; never shown. */
const HIDDEN_DETAILS = new Set(['ip_hash', 'kind']);

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v).trim());

/** "15 Dec 2026" for a YYYY-MM-DD date (no time zone shift); other text is returned as is. */
export function formatDate(v: unknown): string {
  const s = str(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? s : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
}

/** When the enquiry arrived, in India time: "7 Dec 2026, 4:05 pm". */
export function formatReceived(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(d);
}

const detail = (r: EnquiryRow, key: string) => str(r.details?.[key]);

/** "Trichy Airport → Madurai", or the destination / package, for the list. */
export function routeOf(r: EnquiryRow): string {
  const pickup = detail(r, 'pickup');
  const drop = detail(r, 'drop');
  if (pickup && drop) return `${pickup} → ${drop}`;
  return pickup || drop || str(r.item);
}

/** Passengers, or "2 adults, 1 child" when the enquiry gave adults and children. */
export function travellersOf(r: EnquiryRow): string {
  const adults = detail(r, 'adults');
  const children = detail(r, 'children');
  if (adults || children) {
    const parts = [adults && `${adults} adult${adults === '1' ? '' : 's'}`, children && `${children} child${children === '1' ? '' : 'ren'}`];
    return parts.filter(Boolean).join(', ');
  }
  return str(r.passengers);
}

/** Label / value pairs for one enquiry, in reading order; empty values are left out. */
export function enquiryDetailRows(r: EnquiryRow): [string, string][] {
  const rows: [string, string][] = [
    ['Received', formatReceived(r.created_at)],
    ['From', SOURCE_LABELS[r.source] ?? r.source],
    ['Name', str(r.name)],
    ['Phone', str(r.phone)],
    ['Email', str(r.email)],
    ['Preferred contact', detail(r, 'contact_method')],
    ['Service', str(r.service)],
    ['Pickup location', detail(r, 'pickup')],
    ['Drop location', detail(r, 'drop')],
    ['Destination / package', str(r.item)],
    ['Travel date', formatDate(r.travel_date)],
    ['Pickup time', detail(r, 'travel_time')],
    ['Return date', formatDate(detail(r, 'return_date'))],
    ['Number of days', detail(r, 'days')],
    ['Travellers', travellersOf(r)],
    ['Vehicle preference', detail(r, 'vehicle')],
    ['Flight number', detail(r, 'flight_number')],
    ['Message', str(r.message)],
  ];
  const shown = new Set(['pickup', 'drop', 'travel_time', 'return_date', 'days', 'adults', 'children', 'vehicle', 'flight_number', 'contact_method']);
  for (const [key, value] of Object.entries(r.details ?? {})) {
    if (shown.has(key) || HIDDEN_DETAILS.has(key)) continue;
    const text = value !== null && typeof value === 'object' ? JSON.stringify(value) : str(value);
    rows.push([DETAIL_LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), text]);
  }
  return rows.filter(([, v]) => v !== '');
}

/** Digits for tel: and wa.me links ("+91 98765 43210" → "919876543210"). */
export function phoneDigits(phone: string): string {
  return str(phone).replace(/\D/g, '');
}
