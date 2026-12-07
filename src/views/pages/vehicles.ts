import type { SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, commitmentList, ctaBand, ctaButton, curve, filterBar, pageHero, phoneButton, sectionIntro, waButton, withEnquireItem } from '../partials';
import { waLink } from '@/lib/whatsapp';
import { byOrder } from '@/lib/sort';

export function renderVehicles(c: SiteContent): string {
  const list = c.vehicles.filter((v) => v.is_published).sort(byOrder('sort_order'));
  const wa = c.contact.whatsapp_number;
  const phone = c.contact.phones[0];

  const main = html`${pageHero({
    breadcrumb: breadcrumb('Vehicles'),
    eyebrow: 'OUR FLEET',
    title: 'Well-Maintained *Vehicles* for Every Trip',
    description:
      'Choose from clean, air-conditioned hatchbacks, sedans, spacious SUVs, Toyota Innova Hycross MPVs, and 12–14 seater Tempo Travellers driven by experienced Tamil Nadu chauffeurs.',
    actions: [
      ctaButton({ label: 'Book a Vehicle', href: '/booking', icon: 'fas fa-arrow-right' }, 'btn-pill-primary'),
      html`<a href="${waLink(wa, 'Hi Kumaran Elite Travels, I would like to check vehicle availability.')}"
                target="_blank" rel="noopener noreferrer" class="btn-pill-secondary"><i class="fab fa-whatsapp"></i> Check Availability</a>`,
    ],
    meta: [
      { icon: 'fas fa-snowflake', text: 'AC Vehicles' },
      { icon: 'fas fa-satellite-dish', text: 'GPS Tracked & Sanitized' },
      { icon: 'fas fa-user-shield', text: 'Experienced Drivers' },
    ],
    image: '/assets/hero_vehicle.jpg',
    imageAlt: 'Kumaran Elite Travels Premium Taxi Fleet',
    insetImage: '/assets/sedan.jpg',
    insetAlt: 'Executive Sedan Fleet',
    wideMain: true,
  })}
    <!-- CURVED TRANSITION -->
${curve('warm-to-white', 'M0,18 C400,54 1040,0 1440,34 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- FLEET SHOWCASE -->
    <section class="page-section" id="fleet-listing">
      <div class="inner-container">
${filterBar('CHOOSE YOUR RIDE', 'Available Vehicle Categories', '.vehicle-editorial-card', 'Filter vehicle categories', [
  ['all', 'All Fleet'],
  ['compact', 'Hatchback & Sedan'],
  ['suv', 'SUV & Innova'],
  ['group', 'Tempo & Group'],
])}
        <div class="vehicle-showcase-grid">
${list.map(
  (v) => html`          <article class="vehicle-editorial-card" data-category="${v.category}">
            <div class="vehicle-stage${v.image_style === 'photo' ? ' vehicle-stage--photo' : ''}">
              <img src="${safeUrl(v.image)}" alt="${v.image_alt}" loading="lazy">
            </div>
            <span class="vehicle-category-label">${v.category_label}</span>
            <h3>${v.name}</h3>
            <p>${v.summary}</p>
            <div class="vehicle-specs">
${v.specs.map((s) => html`              <span class="spec-pill"><i class="${s.icon}"></i> ${s.text}</span>`)}
            </div>
            <ul class="vehicle-features">
${v.features.map((f) => html`              <li><i class="fas fa-check"></i> ${f}</li>`)}
            </ul>
            <div class="card-action-row">
              ${waButton(wa, v.whatsapp_message, v.book_label)}
              ${ctaButton(withEnquireItem(v.secondary_cta, v.name), 'btn-pill-secondary')}
            </div>
          </article>
`,
)}        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO CREAM -->
${curve('cream', 'M0,34 C460,0 980,54 1440,14 L1440,54 L0,54 Z', '#FBFAF7')}
    <!-- TRANSPORTATION OPTIONS -->
    <section class="page-section page-section--cream">
      <div class="inner-container">
${sectionIntro(
  'RENTAL & TRAVEL OPTIONS',
  'Flexible Ways to Book Our Fleet',
  'Every vehicle in our fleet is available with an experienced local driver for point-to-point or multi-day travel.',
  { center: true },
)}
${commitmentList(
  [
    {
      kicker: 'Option 01',
      title: 'Airport & One-Way Drops',
      text: 'Punctual pickups at Trichy International Airport and fixed-rate one-way taxi drops across Tamil Nadu.',
    },
    {
      kicker: 'Option 02',
      title: 'Multi-Day Outstation Trips',
      text: 'Round-trip cabs for hill station vacations, weekend getaways, and custom Tamil Nadu & Kerala circuits.',
    },
    {
      kicker: 'Option 03',
      title: 'Group & Tourist Bus Booking',
      text: 'Tempo Travellers and group tourist buses tailored for temple tours, weddings, family trips, and corporate teams.',
    },
  ],
  true,
)}      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,16 C460,54 980,0 1440,38 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  'INSTANT ASSISTANCE',
  'Not Sure Which Vehicle Suits Your Group?',
  'Share your passenger count and luggage details — our team will recommend the ideal vehicle and share clear fare details.',
  [ctaButton({ label: 'Open Booking Form', href: '/booking' }, 'btn-pill-gold'), phone ? phoneButton(phone.display, phone.tel) : ''],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'vehicles',
    path: '/vehicles',
    seo: c.seo.vehicles,
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
