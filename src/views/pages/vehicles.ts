import type { SiteContent, Vehicle } from '@/content/types';
import { html, richTitle, type SafeHtml } from '../html';
import { renderPage } from '../layout';
import { ctaBand, ctaButton, curve, sectionIntro } from '../partials';
import { heroImg } from '../hero-image';
import { pageHeroShown, vehiclesHeroMedia } from '../page-hero';
import { waLink } from '@/lib/whatsapp';
import { byOrder } from '@/lib/sort';
import { VEHICLE_BOOKING_SERVICE } from '@/lib/enquiry';

/** The tab key for a vehicle: its card label ("Hatchback", "SUV"…), else its filter category. */
function categoryKey(v: Vehicle): string {
  const key = (v.category_label || v.category || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return key || 'other';
}

/** One tab per category the published fleet uses, in fleet order (no category repeated). */
function categoryTabs(list: Vehicle[]): [string, string][] {
  const tabs = new Map<string, string>();
  for (const v of list) {
    const key = categoryKey(v);
    if (!tabs.has(key)) tabs.set(key, v.category_label || v.category || 'Other');
  }
  return [['all', 'All Fleet'], ...tabs];
}

/** Plain-text WhatsApp message (no asterisks or emoji). */
const waMessage = (name: string) =>
  `Hi Kumaran Elite Travels, I would like to book the ${name}. Please share availability and rates.`;
const WA_GENERAL = 'Hi Kumaran Elite Travels, I would like to book a vehicle. Please share availability and rates.';

/** Up to 3 spec chips from the card's spec pills; the seat count when there are none. */
function specChips(v: Vehicle) {
  if (v.specs.length) return v.specs.slice(0, 3);
  return v.seats ? [{ icon: 'fas fa-user', text: `${v.seats} Seats` }] : [];
}

function vehicleCard(v: Vehicle, wa: string): SafeHtml {
  const chips = specChips(v);
  return html`          <article class="veh-card" data-category="${categoryKey(v)}">
            <div class="veh-card-media">
              ${heroImg({
                src: v.image,
                alt: v.image_alt || v.name,
                className: 'veh-card-img',
                sizes: '(min-width: 1024px) 400px, (min-width: 600px) 50vw, 100vw',
                width: 800,
                height: 500,
              })}
${v.category_label ? html`              <span class="veh-card-badge">${v.category_label}</span>` : ''}
            </div>
            <div class="veh-card-body">
              <h3 class="veh-card-title">${v.name}</h3>
${v.summary ? html`              <p class="veh-card-desc">${v.summary}</p>` : ''}
${
  chips.length
    ? html`              <ul class="veh-card-specs" aria-label="Key features">
${chips.map((s) => html`                <li><i class="${s.icon}" aria-hidden="true"></i> ${s.text}</li>`)}
              </ul>`
    : ''
}
              <div class="veh-card-actions">
                ${ctaButton({ label: 'Book Now', enquire: { service: VEHICLE_BOOKING_SERVICE, item: v.name } }, 'btn-pill-primary')}
${
  wa
    ? html`                <a class="btn-pill-secondary" href="${waLink(wa, waMessage(v.name))}" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp" aria-hidden="true"></i> WhatsApp<span class="ket-sr-only"> about the ${v.name}</span></a>`
    : ''
}
              </div>
            </div>
          </article>
`;
}

const WAYS = [
  {
    icon: 'fas fa-plane-arrival',
    title: 'Airport & One-Way Drops',
    text: 'Punctual pickups at Trichy International Airport and fixed-rate one-way taxi drops across Tamil Nadu.',
  },
  {
    icon: 'fas fa-route',
    title: 'Multi-Day Outstation Trips',
    text: 'Round-trip cabs for hill station vacations, weekend getaways, and custom Tamil Nadu & Kerala circuits.',
  },
  {
    icon: 'fas fa-bus',
    title: 'Group & Tourist Bus Booking',
    text: 'Tempo Travellers and group tourist buses tailored for temple tours, weddings, family trips, and corporate teams.',
  },
];

/** The trust points: the three from the old hero, plus transparent pricing (site copy). */
const TRUST = [
  { icon: 'fas fa-snowflake', title: 'AC Vehicles', text: 'Clean, air-conditioned cabins for every trip.' },
  { icon: 'fas fa-satellite-dish', title: 'GPS Tracked & Sanitized', text: 'GPS-tracked, clean vehicles for safe travel.' },
  { icon: 'fas fa-user-shield', title: 'Experienced Drivers', text: 'Local drivers who know every corner of Tamil Nadu.' },
  { icon: 'fas fa-receipt', title: 'Transparent Pricing', text: 'Clear fare details shared before you travel.' },
];

export function renderVehicles(c: SiteContent): string {
  const list = c.vehicles.filter((v) => v.is_published).sort(byOrder('sort_order'));
  const wa = c.contact.whatsapp_number;
  const tabs = categoryTabs(list);

  const main = html`    <!-- HERO: short dark banner + category tabs (the tabs filter the fleet below) -->
    <section class="kb-hero veh-hero">
      <div class="kb-banner veh-banner">
        <div class="inner-container veh-hero-grid${pageHeroShown('vehicles', c) ? '' : ' veh-hero-grid--text'}">
          <div class="kb-banner-inner">
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">OUR FLEET</span>
            </div>
            <h1 class="kb-title">${richTitle('Well-Maintained *Vehicles* for Every Trip')}</h1>
            <p class="kb-lead veh-lead">Choose from clean, air-conditioned hatchbacks, sedans, spacious SUVs, Toyota Innova Hycross MPVs, and 12–14 seater Tempo Travellers driven by experienced Tamil Nadu chauffeurs.</p>
          </div>
${vehiclesHeroMedia(c, () => heroImg({ src: '/assets/hero_vehicle.jpg', alt: 'Kumaran Elite Travels Premium Taxi Fleet', className: 'veh-hero-img', sizes: '420px', width: 1264, height: 848, naturalWidth: 1264 }))}
        </div>
      </div>
${
  list.length
    ? html`      <div class="inner-container pk-tabs-wrap">
        <div class="filter-pills pk-tabs veh-tabs" data-filter-container=".veh-card" data-tabs-keys role="tablist" aria-label="Filter vehicle categories">
${tabs.map(
  ([key, text], i) =>
    html`          <button type="button" class="filter-pill${i === 0 ? ' active' : ''}" id="veh-tab-${key}" data-filter="${key}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-controls="veh-grid" tabindex="${i === 0 ? '0' : '-1'}">${text}</button>`,
)}
        </div>
      </div>
`
    : ''
}    </section>

    <!-- FLEET -->
    <section class="page-section veh-fleet" id="fleet-listing">
      <div class="inner-container">
${sectionIntro('CHOOSE YOUR RIDE', 'Available Vehicle Categories')}
        <div class="veh-grid" id="veh-grid" role="tabpanel" aria-label="Vehicles">
${list.map((v) => vehicleCard(v, wa))}        </div>
        <p class="veh-empty" id="vehEmpty" role="status"${list.length ? html` hidden` : ''}>No vehicles in this category yet.</p>
      </div>
    </section>

    <!-- WAYS TO BOOK -->
    <section class="page-section veh-ways">
      <div class="inner-container">
${sectionIntro(
  'RENTAL & TRAVEL OPTIONS',
  'Flexible Ways to Book Our Fleet',
  'Every vehicle in our fleet is available with an experienced local driver for point-to-point or multi-day travel.',
  { center: true },
)}        <ul class="veh-ways-row">
${WAYS.map(
  (w) => html`          <li class="veh-way">
            <span class="veh-icon" aria-hidden="true"><i class="${w.icon}"></i></span>
            <h3>${w.title}</h3>
            <p>${w.text}</p>
          </li>`,
)}
        </ul>
      </div>
    </section>

    <!-- WHY OUR FLEET -->
    <section class="veh-trust" aria-labelledby="veh-trust-title">
      <div class="inner-container">
        <h2 class="ket-sr-only" id="veh-trust-title">Why Our Fleet</h2>
        <ul class="veh-trust-grid">
${TRUST.map(
  (t) => html`          <li class="veh-trust-item">
            <span class="veh-icon" aria-hidden="true"><i class="${t.icon}"></i></span>
            <div>
              <h3>${t.title}</h3>
              <p>${t.text}</p>
            </div>
          </li>`,
)}
        </ul>
      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,16 C460,54 980,0 1440,38 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  'INSTANT ASSISTANCE',
  'Need a vehicle for your trip?',
  'Share your passenger count and luggage details — our team will recommend the ideal vehicle and share clear fare details.',
  [
    ctaButton({ label: 'Enquire Now', enquire: { service: VEHICLE_BOOKING_SERVICE } }, 'btn-pill-gold'),
    wa
      ? html`<a href="${waLink(wa, WA_GENERAL)}" target="_blank" rel="noopener noreferrer" class="btn-pill-light-outline"><i class="fab fa-whatsapp" aria-hidden="true"></i> WhatsApp</a>`
      : '',
  ],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'vehicles',
    path: '/vehicles',
    seo: c.seo.vehicles,
    contact: c.contact,
    announcement: c.announcement,
    enquiryServices: [VEHICLE_BOOKING_SERVICE],
    main,
  });
}
