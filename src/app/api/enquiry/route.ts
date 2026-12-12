import { json } from '@/lib/admin/api';
import { clientIp } from '@/lib/admin/throttle-rules';
import { BOOKING_FIELDS, parseEnquiry, todayInIndia } from '@/lib/enquiry';
import { enquiryRow, hashIp, isEnquiryRateLimited, saveEnquiry } from '@/lib/enquiry-store';

export const dynamic = 'force-dynamic';

/** Largest request body accepted (the form's longest fields together are well under this). */
const MAX_BODY_BYTES = 8_000;

/**
 * POST /api/enquiry — the "Plan Your Journey" popup (public/js/enquiry.js) and, with
 * form: "booking", the Booking page form (public/js/booking.js): its own field rules, saved with
 * source "booking" (admin: "Booking form") and rate-limited separately.
 *   200 { ok: true }                       saved
 *   400 { ok: false, errors: {field: msg} } invalid fields (the same rules as the form)
 *   403 / 413 / 415                         another site, too large, not JSON
 *   429 { ok: false, message }              too many enquiries from this visitor or phone
 *   500 { ok: false, message }              could not be saved
 */
export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return json({ ok: false, message: 'Forbidden.' }, 403);
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return json({ ok: false, message: 'Send JSON.' }, 415);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false, message: 'The enquiry is too long.' }, 413);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }

  // Honeypot: people never see this field. Answer as if saved so bots learn nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') return json({ ok: true });

  const booking = body.form === 'booking';
  const source = booking ? 'booking' : 'enquiry';
  const { data, errors } = parseEnquiry(body, todayInIndia(), booking ? BOOKING_FIELDS : undefined);
  if (!data) return json({ ok: false, message: 'Please check the highlighted fields.', errors }, 400);

  const ipHash = await hashIp(clientIp(request.headers));
  if (await isEnquiryRateLimited(ipHash, data.phone, source)) {
    return json({ ok: false, message: `You have sent several ${booking ? 'bookings' : 'enquiries'} in a short time. Please call or WhatsApp us instead.` }, 429);
  }

  const page = typeof body.page === 'string' && /^\/[\w\-/]{0,80}$/.test(body.page) ? body.page : null;
  try {
    await saveEnquiry(enquiryRow(data, { ipHash, page, source }));
  } catch (e) {
    console.error(e);
    return json({ ok: false, message: `Sorry, we could not send your ${booking ? 'booking' : 'enquiry'}. Please try again, or WhatsApp us.` }, 500);
  }
  return json({ ok: true });
}
