/**
 * WhatsApp click-to-chat links. The number always comes from Contact settings (CMS),
 * never from code. Runs on server and client.
 */

/** Keeps digits only; wa.me requires the full international number without "+" or spaces. */
export function normalizeWhatsAppNumber(input: string): string {
  return (input ?? '').replace(/\D/g, '');
}

export function waLink(number: string, message?: string): string {
  const digits = normalizeWhatsAppNumber(number);
  if (!digits) throw new Error('WhatsApp number is not configured');
  const base = `https://wa.me/${digits}`;
  return message && message.trim() ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export interface BookingMessage {
  name: string;
  phone: string;
  email?: string;
  service?: string;
  item?: string;
  pickup?: string;
  drop?: string;
  travelDate?: string;
  travelTime?: string;
  tripType?: string;
  passengers?: number | string;
  vehicle?: string;
  notes?: string;
}

/** Builds the pre-filled booking/enquiry message. Empty fields are omitted, never printed as blanks. */
export function buildBookingMessage(data: BookingMessage, heading = 'Booking Request'): string {
  const lines: [string, string | number | undefined][] = [
    ['Name', data.name],
    ['Phone', data.phone],
    ['Email', data.email],
    ['Service', data.service],
    ['Package / Vehicle', data.item],
    ['Trip Type', data.tripType],
    ['Pickup', data.pickup],
    ['Drop', data.drop],
    ['Travel Date', data.travelDate],
    ['Time', data.travelTime],
    ['Passengers', data.passengers],
    ['Vehicle', data.vehicle],
    ['Notes', data.notes],
  ];
  const body = lines
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
    .map(([k, v]) => `• *${k}:* ${String(v).trim()}`)
    .join('\n');
  return `Hi Kumaran Elite Travels,\n\n*${heading}:*\n${body}`;
}
