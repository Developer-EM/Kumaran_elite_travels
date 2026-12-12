import 'server-only';
import { serviceDb } from './supabase/service';
import { requireEnv } from './env';
import type { EnquiryData } from './enquiry';

/**
 * Saves website enquiries to public.enquiries (written with the secret key only; admins read them
 * through Row Level Security). The trip details the table has no column for go in its `details`
 * JSON column, so no table change is needed (see supabase/migrations/20261207000000_enquiry_details.sql).
 */

/** At most this many enquiries per visitor (IP) and per phone number inside the window. */
export const ENQUIRY_WINDOW_MINUTES = 15;
export const MAX_ENQUIRIES_PER_IP = 5;
export const MAX_ENQUIRIES_PER_PHONE = 3;

/** Keyed hash of the visitor's IP: lets us rate-limit without storing the address itself. */
export async function hashIp(ip: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(requireEnv('SUPABASE_SECRET_KEY')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`enquiry-ip:${ip}`)));
  return Array.from(sig.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Where an enquiry was sent from: the "Plan Your Journey" popup or the Booking page (/booking). */
export type EnquirySource = 'enquiry' | 'booking';

/**
 * True when this visitor or phone number has sent too many enquiries recently (counted per form:
 * popup enquiries and bookings each have the limits above). If the check itself fails the enquiry
 * is let through (a lost customer enquiry costs more than one extra message), and the failure is logged.
 */
export async function isEnquiryRateLimited(ipHash: string, phone: string, source: EnquirySource = 'enquiry'): Promise<boolean> {
  const since = new Date(Date.now() - ENQUIRY_WINDOW_MINUTES * 60_000).toISOString();
  const db = serviceDb();
  const recent = (column: string, value: string) =>
    db.from('enquiries').select('id', { count: 'exact', head: true }).eq('source', source).eq(column, value).gte('created_at', since);
  const [byIp, byPhone] = await Promise.all([recent('details->>ip_hash', ipHash), recent('phone', phone)]);
  if (byIp.error || byPhone.error) {
    console.error('Enquiry rate-limit check failed:', byIp.error?.message ?? byPhone.error?.message);
    return false;
  }
  return (byIp.count ?? 0) >= MAX_ENQUIRIES_PER_IP || (byPhone.count ?? 0) >= MAX_ENQUIRIES_PER_PHONE;
}

/** The row stored for one enquiry. Empty details are left out of the JSON. */
export function enquiryRow(d: EnquiryData, meta: { ipHash: string; page: string | null; source?: EnquirySource }) {
  const details: Record<string, string | number> = {};
  const put = (k: string, v: string | number | null) => {
    if (v !== null && v !== '') details[k] = v;
  };
  put('kind', d.kind);
  put('pickup', d.pickup);
  put('drop', d.drop);
  put('travel_time', d.travel_time);
  put('return_date', d.return_date);
  put('days', d.days);
  put('adults', d.adults);
  put('children', d.children);
  put('vehicle', d.vehicle);
  put('flight_number', d.flight_number);
  put('contact_method', d.contact_method);
  put('page', meta.page);
  put('ip_hash', meta.ipHash);
  const travellers = d.adults !== null || d.children !== null ? (d.adults ?? 0) + (d.children ?? 0) : null;
  return {
    source: meta.source ?? ('enquiry' as EnquirySource),
    name: d.name,
    phone: d.phone,
    service: d.service,
    item: d.destination,
    travel_date: d.travel_date,
    passengers: d.passengers ?? travellers,
    message: d.message,
    details,
  };
}

export async function saveEnquiry(row: ReturnType<typeof enquiryRow>): Promise<void> {
  const { error } = await serviceDb().from('enquiries').insert(row);
  if (error) throw new Error(`Could not save the enquiry: ${error.message}`);
}
