/**
 * The Booking page (/booking): which service a link pre-selects with ?service=<key>.
 * The services themselves are the enquiry form's list (src/lib/enquiry.ts), so a booking is saved
 * and shown in the admin exactly like a popup enquiry (source "booking").
 * Pure functions: used by the page renderer (data-keys on each option, read by public/js/booking.js)
 * and by the tests.
 */
import { ENQUIRY_SERVICES, findService, type EnquiryService } from './enquiry';

/**
 * ?service= keys → service name. The site links to airport, oneway and outstation (Services cards,
 * footer, Destinations cards); the others are accepted so every service can be linked to.
 */
export const BOOKING_SERVICE_KEYS: Record<string, string> = {
  airport: 'Airport Transfer',
  oneway: 'One Way Taxi',
  outstation: 'Round Trip / Outstation',
  roundtrip: 'Round Trip / Outstation',
  local: 'Local Sightseeing',
  sightseeing: 'Local Sightseeing',
  temple: 'Temple Tour',
  tour: 'Tour Package',
  package: 'Tour Package',
  bus: 'Tourist Bus / Tempo Traveller',
  tempo: 'Tourist Bus / Tempo Traveller',
  group: 'Tourist Bus / Tempo Traveller',
  corporate: 'Corporate Travel',
  hotel: 'Hotel Assistance',
};

/** The keys that pre-select one service (for its option's data-keys). */
export function keysFor(serviceName: string): string[] {
  return Object.entries(BOOKING_SERVICE_KEYS)
    .filter(([, name]) => name === serviceName)
    .map(([key]) => key);
}

/**
 * The service a ?service= value pre-selects: a key above, or a service name / older name
 * ("Airport Transfer", "Outstation Trips"). Unknown or empty: none (the form shows no service).
 */
export function serviceFromKey(value: string | null | undefined): EnquiryService | undefined {
  const v = (value ?? '').trim().toLowerCase();
  if (!v) return undefined;
  const name = BOOKING_SERVICE_KEYS[v];
  return name ? ENQUIRY_SERVICES.find((s) => s.name === name) : findService(v);
}
