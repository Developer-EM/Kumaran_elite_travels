import type { Package, SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, ctaBand, ctaButton, curve, filterBar, pageHero, phoneButton, waButton } from '../partials';
import { byOrder } from '@/lib/sort';

export function packageChips(p: Package) {
  return p.chips.map((chip) => {
    if (chip.kind === 'yes') return html`                <span class="inc-chip"><i class="fas fa-check"></i> ${chip.text}</span>`;
    if (chip.kind === 'no') return html`                <span class="inc-chip inc-chip--muted"><i class="fas fa-times"></i> ${chip.text}</span>`;
    return html`                <span class="inc-chip"><i class="${chip.icon || 'fas fa-sliders-h'}"></i> ${chip.text}</span>`;
  });
}

/** Text the home-page search matches against (/packages?search=…): name, destination, tags. */
function searchText(p: Package): string {
  return [p.title, p.slug.replace(/-/g, ' '), p.summary, p.category, p.category_label, ...p.meta.map((m) => m.text)].join(' ').toLowerCase();
}

export function renderPackages(c: SiteContent): string {
  const list = c.packages.filter((p) => p.is_published).sort(byOrder('sort_order'));
  const wa = c.contact.whatsapp_number;
  const phone = c.contact.phones[0];

  const main = html`${pageHero({
    breadcrumb: breadcrumb('Packages'),
    eyebrow: 'CURATED ITINERARIES',
    title: 'South India *Tour Packages*',
    description:
      'Discover curated travel packages from Trichy to misty hill stations, sacred temple towns, coastal landmarks, and Tamil Nadu heritage circuits — tailored to your dates and group size.',
    actions: [
      ctaButton({ label: 'Browse Packages', href: '#packages-list', icon: 'fas fa-arrow-down' }, 'btn-pill-primary'),
      ctaButton(
        { label: 'Plan Custom Package', enquire: { service: 'South India Tour Package', message: 'I would like to plan a custom tour package.' } },
        'btn-pill-secondary',
      ),
    ],
    meta: [
      { icon: 'fas fa-mountain', text: 'Hill Stations' },
      { icon: 'fas fa-gopuram', text: 'Temple & Heritage' },
      { icon: 'fas fa-sliders-h', text: 'Custom Pricing & Dates' },
    ],
    image: '/assets/ooty.jpg',
    imageAlt: 'Ooty Hill Station Tour Package',
    insetImage: '/assets/kodaikanal.jpg',
    insetAlt: 'Kodaikanal Escape',
  })}
    <!-- CURVED TRANSITION -->
${curve('warm-to-white', 'M0,18 C420,54 1020,0 1440,34 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- PACKAGES LISTING -->
    <section class="page-section" id="packages-list">
      <div class="inner-container">
${filterBar('HANDPICKED PACKAGES', 'Explore Our Curated Journeys', '.package-editorial-card', 'Filter tour packages', [
  ['all', 'All Packages'],
  ['hills', 'Hill Stations'],
  ['temple', 'Temple & Heritage'],
  ['coastal', 'Coastal & City'],
])}
        <p class="ket-search-status" id="packageSearchStatus" role="status" hidden></p>
        <div class="packages-editorial-grid">
${list.map(
  (p) => html`          <article class="package-editorial-card" data-category="${p.category}" data-search="${searchText(p)}">
            <div class="package-card-media">
              <img src="${safeUrl(p.image)}" alt="${p.image_alt}" loading="lazy">
              <span class="package-category-badge">${p.category_label}</span>
              <span class="package-duration-badge"><i class="far fa-clock"></i> ${p.duration_label}</span>
            </div>
            <div class="package-card-body">
              <h3><a href="/packages/${p.slug}" class="ket-title-link">${p.title}</a></h3>
              <p class="package-card-desc">${p.summary}</p>
              <div class="package-meta-list">
${p.meta.map((m) => html`                <span><i class="${m.icon}"></i> ${m.text}</span>`)}
              </div>
              <div class="package-inclusions" aria-label="Inclusions and exclusions">
${packageChips(p)}
              </div>
              <div class="package-price-note">
                <span>Pricing</span>
                <strong>${p.price_text}</strong>
              </div>
              <div class="card-action-row">
                ${waButton(wa, p.whatsapp_message, 'Book via WhatsApp')}
                ${ctaButton({ label: 'Enquire', enquire: { service: p.enquire_service, message: p.enquire_message } }, 'btn-pill-secondary')}
              </div>
            </div>
          </article>
`,
)}        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO DARK CTA -->
${curve('white-to-dark', 'M0,38 C460,0 980,54 1440,14 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  'CUSTOMIZED TRAVEL PLANNING',
  'Looking for a Tailored Multi-City Itinerary?',
  'Combine hill stations, temple towns, and coastal destinations into one seamless schedule with the right vehicle for your family or group.',
  [
    ctaButton(
      {
        label: 'Plan Custom Trip',
        enquire: { service: 'South India Tour Package', message: 'I would like to plan a customized multi-destination tour package.' },
      },
      'btn-pill-gold',
    ),
    phone ? phoneButton(phone.display, phone.tel) : '',
  ],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'packages',
    path: '/packages',
    seo: c.seo.packages,
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
