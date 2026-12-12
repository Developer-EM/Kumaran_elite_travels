/**
 * The "Plan Your Journey" enquiry form: services, which fields each service asks for, and the
 * validation used by the API route (src/app/api/enquiry/route.ts). The popup markup
 * (src/views/enquiry.ts) is built from the same definitions, so the browser shows and requires
 * exactly what the server checks. Runs on server and client (no server-only imports).
 */

/** How a service's trip is described; decides which fields the form shows. */
export type EnquiryKind = 'airport' | 'oneway' | 'roundtrip' | 'local' | 'taxi' | 'tour' | 'group';

export interface EnquiryService {
  name: string;
  kind: EnquiryKind;
  /** Older names still used by buttons and CMS content ("Enquire" buttons pass a service name). */
  aliases?: string[];
}

/** The one list of services the enquiry form offers (all pages). */
export const ENQUIRY_SERVICES: EnquiryService[] = [
  { name: 'Airport Transfer', kind: 'airport', aliases: ['Airport Transfers', 'Airport Taxi'] },
  { name: 'One Way Taxi', kind: 'oneway', aliases: ['One Way'] },
  { name: 'Round Trip / Outstation', kind: 'roundtrip', aliases: ['Outstation Trip', 'Outstation Trips', 'Round Trip', 'Outstation'] },
  { name: 'Local Sightseeing', kind: 'local', aliases: ['Local Taxi', 'Sightseeing'] },
  { name: 'Temple Tour', kind: 'tour', aliases: ['Temple Tours'] },
  { name: 'Tour Package', kind: 'tour', aliases: ['South India Tour Package', 'Tour Packages', 'Custom Tour Package'] },
  { name: 'Tourist Bus / Tempo Traveller', kind: 'group', aliases: ['Tourist Bus Booking', 'Tourist Bus', 'Tempo Traveller'] },
  { name: 'Corporate Travel', kind: 'taxi', aliases: ['Corporate Travel & Vehicle Rentals'] },
  { name: 'Hotel Assistance', kind: 'tour', aliases: ['Hotel & Accommodation Assistance'] },
];

/**
 * "Vehicle Booking": offered only on the Vehicles page (added there as an extra service through
 * renderPage's enquiryServices, which the popup gives the taxi fields), so it is not in the list
 * above. The server accepts it as a taxi enquiry.
 */
export const VEHICLE_BOOKING_SERVICE = 'Vehicle Booking';
const PAGE_SERVICES: EnquiryService[] = [{ name: VEHICLE_BOOKING_SERVICE, kind: 'taxi' }];

/** A service offered only on one page (see PAGE_SERVICES). */
export function findPageService(name: string | null | undefined): EnquiryService | undefined {
  const n = (name ?? '').trim().toLowerCase();
  return n ? PAGE_SERVICES.find((s) => s.name.toLowerCase() === n) : undefined;
}

/** Vehicle preference option added after the fleet (no fleet entry exists for it). */
export const EXTRA_VEHICLE_OPTIONS = ['Tourist Bus'];
export const ANY_VEHICLE = 'Any vehicle';
export const CONTACT_METHODS = ['WhatsApp', 'Call'] as const;
export type ContactMethod = (typeof CONTACT_METHODS)[number];

const TAXI: EnquiryKind[] = ['airport', 'oneway', 'roundtrip', 'local', 'taxi'];

/**
 * Trip fields. `show`: the kinds that ask for the field; `required`: the kinds that must fill it.
 * Name, phone, service, contact method and message are always shown.
 */
export const TRIP_FIELDS = {
  pickup: { show: [...TAXI, 'group'], required: [...TAXI, 'group'] },
  drop: { show: ['airport', 'oneway', 'roundtrip', 'taxi', 'group'], required: ['airport', 'oneway', 'roundtrip', 'taxi', 'group'] },
  destination: { show: ['tour'], required: ['tour'] },
  travel_date: { show: [...TAXI, 'tour', 'group'], required: [...TAXI, 'tour', 'group'] },
  travel_time: { show: TAXI, required: [] },
  return_date: { show: ['roundtrip', 'group'], required: [] },
  days: { show: ['tour'], required: [] },
  passengers: { show: [...TAXI, 'group'], required: [] },
  adults: { show: ['tour'], required: [] },
  children: { show: ['tour'], required: [] },
  vehicle: { show: [...TAXI, 'tour'], required: [] },
  flight_number: { show: ['airport'], required: [] },
} satisfies Record<string, { show: EnquiryKind[]; required: EnquiryKind[] }>;

export type TripField = keyof typeof TRIP_FIELDS;

/** Which kinds show and require each trip field: TRIP_FIELDS (the popup) or BOOKING_FIELDS (the Booking page). */
export type FieldRules = Record<TripField, { show: readonly EnquiryKind[]; required: readonly EnquiryKind[] }>;

const ALL_KINDS: EnquiryKind[] = ['airport', 'oneway', 'roundtrip', 'local', 'taxi', 'tour', 'group'];
const NOT_ASKED = { show: [], required: [] };

/**
 * The Booking page form (/booking): pickup, travel date for every service; a drop location for
 * every service except local sightseeing and tours (temple tours, tour packages, hotel assistance);
 * pickup time, passengers and vehicle optional for all. Validated by parseEnquiry like the popup.
 */
export const BOOKING_FIELDS: FieldRules = {
  pickup: { show: ALL_KINDS, required: ALL_KINDS },
  drop: TRIP_FIELDS.drop,
  destination: NOT_ASKED,
  travel_date: { show: ALL_KINDS, required: ALL_KINDS },
  travel_time: { show: ALL_KINDS, required: [] },
  return_date: NOT_ASKED,
  days: NOT_ASKED,
  passengers: { show: ALL_KINDS, required: [] },
  adults: NOT_ASKED,
  children: NOT_ASKED,
  vehicle: { show: ALL_KINDS, required: [] },
  flight_number: NOT_ASKED,
};

export const LIMITS = {
  name: 80,
  phone: 20,
  place: 150,
  flight_number: 12,
  vehicle: 80,
  message: 1000,
  passengers: 60,
  people: 100,
  days: 60,
} as const;

/** Finds a service by its name or one of its older names (case-insensitive). */
export function findService(name: string | null | undefined): EnquiryService | undefined {
  const n = (name ?? '').trim().toLowerCase();
  if (!n) return undefined;
  return ENQUIRY_SERVICES.find((s) => s.name.toLowerCase() === n || s.aliases?.some((a) => a.toLowerCase() === n));
}

/**
 * Indian phone number: 10 digits, optionally after +91 / 91 / 0. Spaces, dashes, dots and
 * brackets are ignored. Returns "+91 98765 43210", or null when it is not a valid number.
 */
export function normalizeIndianPhone(input: string): string | null {
  const compact = (input ?? '').replace(/[\s\-().]/g, '');
  const m = /^(?:\+?91|0)?(\d{10})$/.exec(compact);
  if (!m) return null;
  return `+91 ${m[1].slice(0, 5)} ${m[1].slice(5)}`;
}

/** Today's date in India (YYYY-MM-DD), so "not in the past" matches the customer's calendar. */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export interface EnquiryData {
  name: string;
  phone: string;
  service: string;
  kind: EnquiryKind;
  pickup: string | null;
  drop: string | null;
  destination: string | null;
  travel_date: string | null;
  travel_time: string | null;
  return_date: string | null;
  days: number | null;
  passengers: number | null;
  adults: number | null;
  children: number | null;
  vehicle: string | null;
  flight_number: string | null;
  contact_method: ContactMethod;
  message: string | null;
}

export type EnquiryErrors = Partial<Record<keyof EnquiryData | 'form', string>>;

/** Trims, removes control characters and collapses runs of spaces (newlines kept when `multiline`). */
export function cleanText(v: unknown, max: number, multiline = false): string {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  let s = String(v).replace(/\r\n?/g, '\n');
  // eslint-disable-next-line no-control-regex
  s = s.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ');
  s = multiline ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  return s.trim().slice(0, max);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function validDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Adds whole years to a YYYY-MM-DD date (used for the furthest travel date accepted). */
function addYears(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
}

/**
 * Validates one submission. `today` is India's date (todayInIndia()). Fields the chosen service
 * does not ask for are dropped, so a hidden field can never be required or stored. `rules`: the
 * form's field rules (the popup's by default; the Booking page passes BOOKING_FIELDS).
 */
export function parseEnquiry(
  input: Record<string, unknown>,
  today: string,
  rules: FieldRules = TRIP_FIELDS,
): { data: EnquiryData | null; errors: EnquiryErrors } {
  const errors: EnquiryErrors = {};
  const name = cleanText(input.name, LIMITS.name);
  if (name.length < 2) errors.name = 'Please enter your name.';

  const phoneRaw = cleanText(input.phone, LIMITS.phone);
  const phone = normalizeIndianPhone(phoneRaw);
  if (!phoneRaw) errors.phone = 'Please enter your phone number.';
  else if (!phone) errors.phone = 'Enter a 10-digit Indian mobile number (optionally with +91).';

  const serviceName = cleanText(input.service, 120);
  const service = findService(serviceName) ?? findPageService(serviceName);
  if (!service) errors.service = 'Please choose a service.';
  const kind = service?.kind;

  const shown = (f: TripField) => Boolean(kind && rules[f].show.includes(kind));
  const needed = (f: TripField) => Boolean(kind && rules[f].required.includes(kind));

  const text = (f: TripField, max: number, label: string): string | null => {
    if (!shown(f)) return null;
    const v = cleanText(input[f], max);
    if (!v) {
      if (needed(f)) errors[f] = `Please enter the ${label}.`;
      return null;
    }
    if (v.length < 2) errors[f] = `Please enter a valid ${label}.`;
    return v;
  };

  const int = (f: TripField, min: number, max: number, label: string): number | null => {
    if (!shown(f)) return null;
    const raw = cleanText(input[f], 6);
    if (!raw) {
      if (needed(f)) errors[f] = `Please enter the ${label}.`;
      return null;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      errors[f] = `Enter a number from ${min} to ${max}.`;
      return null;
    }
    return n;
  };

  const date = (f: 'travel_date' | 'return_date', label: string): string | null => {
    if (!shown(f)) return null;
    const v = cleanText(input[f], 10);
    if (!v) {
      if (needed(f)) errors[f] = `Please choose the ${label}.`;
      return null;
    }
    if (!validDate(v)) errors[f] = `Please choose a valid ${label}.`;
    else if (v < today) errors[f] = `The ${label} cannot be in the past.`;
    else if (v > addYears(today, 2)) errors[f] = `Please choose a ${label} within the next two years.`;
    return v;
  };

  const pickup = text('pickup', LIMITS.place, 'pickup location');
  const drop = text('drop', LIMITS.place, kind === 'group' ? 'drop or destination' : 'drop location');
  const destination = text('destination', LIMITS.place, 'destination or package');
  const travel_date = date('travel_date', 'travel date');
  const return_date = date('return_date', 'return date');
  if (return_date && travel_date && !errors.return_date && !errors.travel_date && return_date < travel_date) {
    errors.return_date = 'The return date must be on or after the travel date.';
  }

  let travel_time: string | null = null;
  if (shown('travel_time')) {
    const t = cleanText(input.travel_time, 5);
    if (t && !TIME_RE.test(t)) errors.travel_time = 'Please choose a valid time.';
    else travel_time = t || null;
  }

  const days = int('days', 1, LIMITS.days, 'number of days');
  const passengers = int('passengers', 1, LIMITS.passengers, 'number of passengers');
  const adults = int('adults', 1, LIMITS.people, 'number of adults');
  const children = int('children', 0, LIMITS.people, 'number of children');

  let vehicle: string | null = null;
  if (shown('vehicle')) {
    const v = cleanText(input.vehicle, LIMITS.vehicle);
    vehicle = v && v !== ANY_VEHICLE ? v : null;
  }

  let flight_number: string | null = null;
  if (shown('flight_number')) {
    const f = cleanText(input.flight_number, LIMITS.flight_number).toUpperCase();
    if (f && !/^[A-Z0-9][A-Z0-9 -]{1,11}$/.test(f)) errors.flight_number = 'Enter a flight number such as 6E 7134.';
    else flight_number = f || null;
  }

  const cm = cleanText(input.contact_method, 20);
  const contact_method: ContactMethod = cm === 'Call' ? 'Call' : 'WhatsApp';
  const message = cleanText(input.message, LIMITS.message, true) || null;

  if (Object.keys(errors).length || !service || !phone) return { data: null, errors };
  return {
    data: {
      name,
      phone,
      service: service.name,
      kind: service.kind,
      pickup,
      drop,
      destination,
      travel_date,
      travel_time,
      return_date,
      days,
      passengers,
      adults,
      children,
      vehicle,
      flight_number,
      contact_method,
      message,
    },
    errors,
  };
}

/** Labels for the stored trip details (admin view). Keys are those of the `details` JSON. */
export const DETAIL_LABELS: Record<string, string> = {
  pickup: 'Pickup location',
  drop: 'Drop location',
  travel_time: 'Pickup time',
  return_date: 'Return date',
  days: 'Number of days',
  adults: 'Adults',
  children: 'Children',
  vehicle: 'Vehicle preference',
  flight_number: 'Flight number',
  contact_method: 'Preferred contact',
  page: 'Sent from page',
};
