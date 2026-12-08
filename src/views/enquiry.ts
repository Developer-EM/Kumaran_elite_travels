/**
 * "Plan Your Journey" enquiry popup (every public page). Opened by the Enquiry Now tab and by any
 * button with data-enquire-service (see ctaButton). Behaviour: public/js/enquiry.js. Saving:
 * POST /api/enquiry. Which fields each service shows comes from src/lib/enquiry.ts.
 */
import type { ContactInfo, SiteContent } from '@/content/types';
import { html, type SafeHtml } from './html';
import { waLink } from '@/lib/whatsapp';
import {
  ANY_VEHICLE,
  ENQUIRY_SERVICES,
  EXTRA_VEHICLE_OPTIONS,
  LIMITS,
  TRIP_FIELDS,
  findService,
  todayInIndia,
  type EnquiryKind,
  type TripField,
} from '@/lib/enquiry';

type EnquiryContent = Pick<SiteContent, 'vehicles' | 'packages' | 'places'>;

/**
 * The page's content, for the vehicle and destination lists. Set by htmlPage() around the
 * (synchronous) render, so the page views do not have to pass it. Without it (unit tests) the
 * lists hold only the fixed options.
 */
let current: EnquiryContent | null = null;

export function withEnquiryContent<T>(content: EnquiryContent, render: () => T): T {
  const previous = current;
  current = content;
  try {
    return render();
  } finally {
    current = previous;
  }
}

/** Vehicle preference options: the published fleet, then the fixed extras. */
export function vehicleOptions(c: EnquiryContent | null = current): string[] {
  const fleet = (c?.vehicles ?? [])
    .filter((v) => v.is_published !== false)
    .map((v) => (v.seats ? `${v.name} (${v.seats} seater)` : v.name));
  return [...new Set([...fleet, ...EXTRA_VEHICLE_OPTIONS])];
}

/** Last choice of the destination list: shows a text box for a place that is not listed. */
export const OTHER_DESTINATION = 'Other / not sure';

/** Destination choices, grouped: the tour packages, then the destinations (none repeated). */
export function destinationGroups(c: EnquiryContent | null = current): { packages: string[]; places: string[] } {
  const packages = [...new Set((c?.packages ?? []).filter((p) => p.is_published !== false).map((p) => p.title))];
  const places = [...new Set((c?.places ?? []).filter((p) => p.is_published !== false).map((p) => p.name))].filter(
    (n) => !packages.includes(n),
  );
  return { packages, places };
}

const kinds = (list: readonly EnquiryKind[]) => list.join(' ');

interface FieldOptions {
  id: string;
  label: string;
  control: SafeHtml;
  /** A trip field: shown only for the services that ask for it. */
  trip?: TripField;
  full?: boolean;
  optional?: boolean;
  /** Label used for Tourist Bus / Tempo Traveller (e.g. "Drop / destination"). */
  groupLabel?: string;
}

function field(o: FieldOptions): SafeHtml {
  const t = o.trip ? TRIP_FIELDS[o.trip] : null;
  const attrs = t
    ? html` data-show="${kinds(t.show)}"${t.required.length ? html` data-required-for="${kinds(t.required)}"` : ''} hidden`
    : '';
  const label = html`${o.label}${o.optional ? html` <span class="eq-optional">(optional)</span>` : ''}`;
  return html`          <div class="eq-field${o.full ? ' eq-field--full' : ''}${o.trip ? html` eq-f-${o.trip}` : ''}"${attrs}>
            <label for="${o.id}"${o.groupLabel ? html` data-label="${o.label}" data-label-group="${o.groupLabel}"` : ''}>${label}</label>
            ${o.control}
            <p class="eq-error" id="${o.id}-error" hidden></p>
          </div>`;
}

const described = (id: string) => html`aria-describedby="${id}-error"`;

export function renderEnquiryModal(contact: ContactInfo, extraServices: string[] = []): SafeHtml {
  const today = todayInIndia();
  const extras = extraServices.filter((s) => !findService(s));
  const vehicles = vehicleOptions();
  const destinations = destinationGroups();
  const group = (label: string, list: string[]) =>
    list.length
      ? html`              <optgroup label="${label}">
${list.map((d) => html`                <option value="${d}">${d}</option>`)}
              </optgroup>`
      : '';

  const text = (id: string, name: TripField, max: number, extra: SafeHtml | '' = '') =>
    html`<input type="text" id="${id}" name="${name}" maxlength="${max}" ${described(id)}${extra}>`;
  const num = (id: string, name: TripField, min: number, max: number) =>
    html`<input type="number" id="${id}" name="${name}" inputmode="numeric" min="${min}" max="${max}" step="1" ${described(id)}>`;
  const date = (id: string, name: TripField) => html`<input type="date" id="${id}" name="${name}" min="${today}" ${described(id)}>`;

  return html`
  <!-- ENQUIRY MODAL (behaviour: /js/enquiry.js, saved by POST /api/enquiry) -->
  <div class="enquiry-modal-backdrop" id="enquiryModalBackdrop" inert>
    <div class="enquiry-modal" role="dialog" aria-modal="true" aria-labelledby="eqTitle" aria-describedby="eqIntro">
      <div class="enquiry-modal-header">
        <h3 id="eqTitle">Plan Your Journey</h3>
        <p id="eqIntro">Fill in your details and we will get back to you shortly.</p>
        <button type="button" class="enquiry-modal-close" id="enquiryModalClose" aria-label="Close">&#x2715;</button>
      </div>
      <form class="enquiry-form" id="enquiryForm" novalidate data-today="${today}">
        <div class="eq-body">
          <div class="eq-grid">
${field({
  id: 'eq-name',
  label: 'Your name',
  control: html`<input type="text" id="eq-name" name="name" required autocomplete="name" maxlength="${LIMITS.name}" placeholder="e.g. Rajesh Kumar" ${described('eq-name')}>`,
})}
${field({
  id: 'eq-phone',
  label: 'Phone number',
  control: html`<input type="tel" id="eq-phone" name="phone" required inputmode="numeric" autocomplete="tel" maxlength="${LIMITS.phone}" placeholder="98765 43210" ${described('eq-phone')}>`,
})}
${field({
  id: 'eq-service',
  label: 'Service required',
  full: true,
  control: html`<select id="eq-service" name="service" required ${described('eq-service')}>
              <option value="">Select a service</option>
${ENQUIRY_SERVICES.map(
  (s) => html`              <option value="${s.name}" data-kind="${s.kind}"${s.aliases?.length ? html` data-aliases="${s.aliases.join('|')}"` : ''}>${s.name}</option>`,
)}
${extras.map((s) => html`              <option value="${s}" data-kind="taxi">${s}</option>`)}
            </select>`,
})}
${field({ id: 'eq-pickup', trip: 'pickup', label: 'Pickup location', control: text('eq-pickup', 'pickup', LIMITS.place, html` autocomplete="street-address" placeholder="e.g. Trichy Airport"`) })}
${field({
  id: 'eq-drop',
  trip: 'drop',
  label: 'Drop location',
  groupLabel: 'Drop / destination',
  control: text('eq-drop', 'drop', LIMITS.place, html` autocomplete="off" placeholder="e.g. Madurai"`),
})}
${field({
  id: 'eq-destination',
  trip: 'destination',
  label: 'Destination or package',
  full: true,
  control: html`<select id="eq-destination" name="destination" ${described('eq-destination')}>
              <option value="">Select a destination or package</option>
${group('Packages', destinations.packages)}
${group('Destinations', destinations.places)}
              <option value="${OTHER_DESTINATION}">${OTHER_DESTINATION}</option>
            </select>
            <div class="eq-other" id="eqDestinationOther" hidden>
              <label for="eq-destination-other" class="ket-sr-only">Type your destination</label>
              <input type="text" id="eq-destination-other" maxlength="${LIMITS.place}" autocomplete="off" placeholder="Type your destination" ${described('eq-destination-other')} disabled>
              <p class="eq-error" id="eq-destination-other-error" hidden></p>
            </div>`,
})}
${field({ id: 'eq-date', trip: 'travel_date', label: 'Travel date', control: date('eq-date', 'travel_date') })}
${field({ id: 'eq-time', trip: 'travel_time', label: 'Pickup time', optional: true, control: html`<input type="time" id="eq-time" name="travel_time" ${described('eq-time')}>` })}
${field({ id: 'eq-return', trip: 'return_date', label: 'Return date', optional: true, control: date('eq-return', 'return_date') })}
${field({ id: 'eq-days', trip: 'days', label: 'Number of days', optional: true, control: num('eq-days', 'days', 1, LIMITS.days) })}
${field({ id: 'eq-adults', trip: 'adults', label: 'Adults', optional: true, control: num('eq-adults', 'adults', 1, LIMITS.people) })}
${field({ id: 'eq-children', trip: 'children', label: 'Children', optional: true, control: num('eq-children', 'children', 0, LIMITS.people) })}
${field({ id: 'eq-passengers', trip: 'passengers', label: 'Passengers', optional: true, control: num('eq-passengers', 'passengers', 1, LIMITS.passengers) })}
${field({
  id: 'eq-vehicle',
  trip: 'vehicle',
  label: 'Vehicle preference',
  control: html`<select id="eq-vehicle" name="vehicle" ${described('eq-vehicle')}>
              <option value="${ANY_VEHICLE}" selected>Any</option>
${vehicles.map((v) => html`              <option value="${v}">${v}</option>`)}
            </select>`,
})}
${field({
  id: 'eq-flight',
  trip: 'flight_number',
  label: 'Flight number',
  optional: true,
  control: text('eq-flight', 'flight_number', LIMITS.flight_number, html` autocomplete="off" autocapitalize="characters" placeholder="e.g. 6E 7134"`),
})}
          <fieldset class="eq-field eq-field--full eq-contact">
            <legend>Preferred contact method</legend>
            <div class="eq-choices">
              <label class="eq-choice"><input type="radio" name="contact_method" value="WhatsApp" checked> WhatsApp</label>
              <label class="eq-choice"><input type="radio" name="contact_method" value="Call"> Call</label>
            </div>
          </fieldset>
${field({
  id: 'eq-msg',
  label: 'Message',
  optional: true,
  full: true,
  control: html`<textarea id="eq-msg" name="message" rows="3" maxlength="${LIMITS.message}" placeholder="Tell us about your travel plans..." ${described('eq-msg')}></textarea>`,
})}
          </div>
          <div class="eq-hp" aria-hidden="true">
            <label for="eq-website">Website</label>
            <input type="text" id="eq-website" name="website" tabindex="-1" autocomplete="off">
          </div>
        </div>
        <div class="eq-footer">
          <p class="eq-status" id="eqStatus" role="status" aria-live="polite"></p>
          <div class="eq-actions">
            <button type="submit" class="eq-submit" id="eqSubmitBtn"><i class="fas fa-paper-plane" aria-hidden="true"></i> <span>Send Enquiry</span></button>
            <a href="${waLink(contact.whatsapp_number, 'Hi Kumaran Elite Travels, I would like to enquire.')}"
              target="_blank" rel="noopener noreferrer" class="eq-whatsapp" id="eqWhatsApp"><i class="fab fa-whatsapp" aria-hidden="true"></i> WhatsApp Us</a>
          </div>
        </div>
      </form>
    </div>
  </div>
`;
}
