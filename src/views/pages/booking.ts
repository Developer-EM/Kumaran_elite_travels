/**
 * Booking page (/booking): the About page's compact banner (admin: Contact settings → Booking page
 * hero), then the booking form on a cream band, then the dark call/WhatsApp band, as on the other
 * pages. The form keeps the Contact page's form styles (.contact-form-panel, .cf-*).
 *
 * Behaviour: public/js/booking.js pre-selects the service from ?service=<key> (data-keys on each
 * option, src/lib/booking.ts), shows only the fields the service asks for (data-show), validates,
 * saves the booking through POST /api/enquiry (form: "booking", the popup's saving code) and opens
 * WhatsApp with the details. Field rules: BOOKING_FIELDS in src/lib/enquiry.ts.
 */
import type { SiteContent, SeoMeta } from '@/content/types';
import { html, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { aboutStyleBanner } from '../page-hero';
import { ctaBand, curve, waButton } from '../partials';
import { BOOKING_FIELDS, ENQUIRY_SERVICES, LIMITS, todayInIndia, type EnquiryKind, type TripField } from '@/lib/enquiry';
import { keysFor } from '@/lib/booking';
import { PAGE_HERO_PAGES } from '@/lib/page-hero';
import { byOrder } from '@/lib/sort';
import { waLink } from '@/lib/whatsapp';

/** WhatsApp first message without the form details (call band; "Open WhatsApp again" until the form fills it in). */
const BOOK_MESSAGE = 'Hi Kumaran Elite Travels, I would like to book a ride.';

/** Used only if the booking page has no SEO record (the seed and the database have one). */
const FALLBACK_SEO: SeoMeta = {
  page_key: 'booking',
  title: 'Book Your Ride | Kumaran Elite Travels Trichy',
  description: 'Book a taxi, airport transfer, outstation trip or tour with Kumaran Elite Travels in Trichy. Confirm your booking on WhatsApp.',
  keywords: '',
  og_title: null,
  og_description: null,
  og_image: null,
};

const kinds = (list: readonly EnquiryKind[]) => list.join(' ');

interface FieldOptions {
  id: string;
  label: string;
  control: SafeHtml;
  /** A trip field: shown only for the services that ask for it (BOOKING_FIELDS). */
  trip?: TripField;
  required?: boolean;
  optional?: boolean;
  full?: boolean;
}

function field(o: FieldOptions): SafeHtml {
  const rule = o.trip ? BOOKING_FIELDS[o.trip] : null;
  const attrs = rule ? html` data-show="${kinds(rule.show)}"${rule.required.length ? html` data-required-for="${kinds(rule.required)}"` : ''}` : '';
  const mark = o.required ? html` <span class="bk-req" aria-hidden="true">*</span>` : o.optional ? html` <span class="bk-optional">(optional)</span>` : '';
  return html`              <div class="cf-field${o.full ? ' cf-field--full' : ''}"${attrs}>
                <label for="${o.id}">${o.label}${mark}</label>
                ${o.control}
                <span class="cf-error" id="${o.id}-error" aria-live="polite"></span>
              </div>`;
}

const described = (id: string) => html`aria-describedby="${id}-error"`;

export function renderBooking(c: SiteContent): string {
  const today = todayInIndia();
  const phone = c.contact.phones[0];
  // Vehicle preference: the published fleet, in the Vehicles page's order.
  const vehicles = [...new Set(c.vehicles.filter((v) => v.is_published !== false).sort(byOrder('sort_order')).map((v) => (v.seats ? `${v.name} (${v.seats} seater)` : v.name)))];

  const main = html`    <!-- BANNER: the About page's compact banner (admin: Contact settings → Booking page hero) -->
    ${aboutStyleBanner('booking', c, { fallback: PAGE_HERO_PAGES.booking.image, extraClass: 'bk-banner', leadClass: 'kb-lead bk-lead' })}

    <!-- BOOKING FORM (behaviour: /js/booking.js, saved by POST /api/enquiry as a "Booking form" enquiry) -->
    <section class="page-section page-section--cream bk-section" id="booking-form">
      <div class="inner-container">
        <div class="contact-form-panel bk-card">
          <div class="bk-form-wrap" id="bookingFormWrap">
            <h2>Trip Details</h2>
            <p class="form-sub">Fields marked <span aria-hidden="true">*</span><span class="ket-sr-only">with an asterisk</span> are required. We reply on WhatsApp or by phone.</p>
            <form id="bookingForm" class="bk-form" novalidate data-today="${today}">
              <div class="cf-grid">
${field({
  id: 'bk-service',
  label: 'Service',
  required: true,
  full: true,
  control: html`<select id="bk-service" name="service" required ${described('bk-service')}>
                  <option value="">Select a service</option>
${ENQUIRY_SERVICES.map((s) => {
  const keys = keysFor(s.name);
  return html`                  <option value="${s.name}" data-kind="${s.kind}"${keys.length ? html` data-keys="${keys.join(' ')}"` : ''}${
    s.aliases?.length ? html` data-aliases="${s.aliases.join('|')}"` : ''
  }>${s.name}</option>`;
})}
                </select>`,
})}
${field({
  id: 'bk-name',
  label: 'Full name',
  required: true,
  control: html`<input type="text" id="bk-name" name="name" required autocomplete="name" maxlength="${LIMITS.name}" placeholder="e.g. Rajesh Kumar" ${described('bk-name')}>`,
})}
${field({
  id: 'bk-phone',
  label: 'Phone number',
  required: true,
  control: html`<input type="tel" id="bk-phone" name="phone" required inputmode="tel" autocomplete="tel" maxlength="${LIMITS.phone}" placeholder="+91 98765 43210" ${described('bk-phone')}>`,
})}
${field({
  id: 'bk-pickup',
  trip: 'pickup',
  label: 'Pickup location',
  required: true,
  control: html`<input type="text" id="bk-pickup" name="pickup" required autocomplete="street-address" maxlength="${LIMITS.place}" placeholder="e.g. Trichy Airport" ${described('bk-pickup')}>`,
})}
${field({
  id: 'bk-drop',
  trip: 'drop',
  label: 'Drop location',
  required: true,
  control: html`<input type="text" id="bk-drop" name="drop" required autocomplete="off" maxlength="${LIMITS.place}" placeholder="e.g. Madurai" ${described('bk-drop')}>`,
})}
${field({
  id: 'bk-date',
  trip: 'travel_date',
  label: 'Travel date',
  required: true,
  control: html`<input type="date" id="bk-date" name="travel_date" required min="${today}" ${described('bk-date')}>`,
})}
${field({ id: 'bk-time', trip: 'travel_time', label: 'Pickup time', optional: true, control: html`<input type="time" id="bk-time" name="travel_time" ${described('bk-time')}>` })}
${field({
  id: 'bk-passengers',
  trip: 'passengers',
  label: 'Number of passengers',
  optional: true,
  control: html`<input type="number" id="bk-passengers" name="passengers" inputmode="numeric" min="1" max="${LIMITS.passengers}" step="1" placeholder="e.g. 2" ${described('bk-passengers')}>`,
})}
${field({
  id: 'bk-vehicle',
  trip: 'vehicle',
  label: 'Vehicle preference',
  control: html`<select id="bk-vehicle" name="vehicle" ${described('bk-vehicle')}>
                  <option value="" selected>No preference</option>
${vehicles.map((v) => html`                  <option value="${v}">${v}</option>`)}
                </select>`,
})}
${field({
  id: 'bk-message',
  label: 'Message',
  optional: true,
  full: true,
  control: html`<textarea id="bk-message" name="message" rows="3" maxlength="${LIMITS.message}" placeholder="Flight number, luggage, stops on the way..." ${described('bk-message')}></textarea>`,
})}
              </div>
              <div class="eq-hp" aria-hidden="true">
                <label for="bk-website">Website</label>
                <input type="text" id="bk-website" name="website" tabindex="-1" autocomplete="off">
              </div>
              <div class="cf-actions">
                <button type="submit" class="btn-pill-primary bk-submit" id="bookingSubmit"><i class="fab fa-whatsapp" aria-hidden="true"></i> <span>Book via WhatsApp</span></button>
              </div>
              <p class="bk-note">We save your booking and open WhatsApp with your details. Press Send in WhatsApp to confirm.</p>
              <div id="bookingStatus" class="cf-status" role="status" aria-live="polite"></div>
            </form>
          </div>

          <!-- Shown after sending (booking.js) -->
          <div class="bk-done" id="bookingDone" hidden tabindex="-1" aria-labelledby="bookingDoneTitle">
            <span class="bk-done-icon" aria-hidden="true"><i class="fas fa-check"></i></span>
            <h2 id="bookingDoneTitle">Thank You! Your Booking Request Is Ready</h2>
            <p id="bookingDoneText">We have opened WhatsApp with your booking details. Press Send in WhatsApp and our team will confirm your ride shortly.</p>
            <p class="bk-done-note" id="bookingDoneNote" hidden></p>
            <div class="cf-actions">
              <a href="${waLink(c.contact.whatsapp_number, BOOK_MESSAGE)}" class="btn-pill-primary" id="bookingWhatsAppAgain" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp" aria-hidden="true"></i> Open WhatsApp again<span class="ket-sr-only"> (opens in a new tab)</span></a>
              <button type="button" class="btn-pill-secondary" id="bookingAnother">Book another ride</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,16 C460,54 980,0 1440,38 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  '24/7 BOOKING DESK',
  'Prefer to Talk to Our Team?',
  `Call ${phone?.display ?? 'our travel desk'} or message us on WhatsApp, and our Trichy travel desk will plan your ride with you.`,
  [
    waButton(c.contact.whatsapp_number, BOOK_MESSAGE, 'WhatsApp Us', 'btn-pill-gold'),
    phone ? html`<a href="tel:${phone.tel}" class="btn-pill-light-outline"><i class="fas fa-phone-alt" aria-hidden="true"></i> Call ${phone.display}</a>` : '',
  ],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'none',
    path: '/booking',
    seo: c.seo.booking ?? FALLBACK_SEO,
    contact: c.contact,
    announcement: c.announcement,
    main,
    scripts: ['/js/pages.js', '/js/booking.js'],
  });
}
