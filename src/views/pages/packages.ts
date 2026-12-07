import type { Package, SiteContent } from '@/content/types';
import { html, richTitle, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, ctaBand, ctaButton, curve, phoneButton, sectionIntro, waButton } from '../partials';
import { heroImg } from '../hero-image';
import { byOrder } from '@/lib/sort';

/** Category tabs in the hero: the categories the packages already use. */
const PACKAGE_TABS: [string, string][] = [
  ['all', 'All Packages'],
  ['hills', 'Hill Stations'],
  ['temple', 'Temple & Heritage'],
  ['coastal', 'Coastal & City'],
];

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

  const main = html`    <!-- HERO: short banner + category tabs (the tabs filter the package cards below) -->
    <section class="pk-hero kb-hero">
      <div class="kb-banner">
        ${heroImg({ src: '/assets/ooty.jpg', alt: 'Ooty Hill Station Tour Package', className: 'kb-banner-img', sizes: '100vw', width: 1024, height: 1024, naturalWidth: 1024, eager: true })}
        <div class="kb-banner-shade" aria-hidden="true"></div>
        <div class="inner-container kb-banner-inner">
          ${breadcrumb('Packages')}
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">CURATED ITINERARIES</span>
          </div>
          <h1 class="kb-title">${richTitle('South India *Tour Packages*')}</h1>
          <p class="kb-lead">Discover curated travel packages from Trichy to misty hill stations, sacred temple towns, coastal landmarks, and Tamil Nadu heritage circuits — tailored to your dates and group size.</p>
          <div class="kb-actions">
            ${ctaButton(
              { label: 'Plan Custom Package', enquire: { service: 'South India Tour Package', message: 'I would like to plan a custom tour package.' } },
              'btn-pill-light-outline',
            )}
          </div>
        </div>
      </div>
      <div class="inner-container pk-tabs-wrap">
        <div class="filter-pills pk-tabs" data-filter-container=".package-editorial-card" data-tabs-keys role="tablist" aria-label="Filter tour packages">
${PACKAGE_TABS.map(
  ([key, text], i) =>
    html`          <button type="button" class="filter-pill${i === 0 ? ' active' : ''}" id="pk-tab-${key}" data-filter="${key}" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-controls="packages-grid" tabindex="${i === 0 ? '0' : '-1'}">${text}</button>`,
)}
        </div>
      </div>
    </section>

    <!-- PACKAGES LISTING -->
    <section class="page-section" id="packages-list">
      <div class="inner-container">
${sectionIntro('HANDPICKED PACKAGES', 'Explore Our Curated Journeys')}
        <p class="ket-search-status" id="packageSearchStatus" role="status" hidden></p>
        <div class="packages-editorial-grid" id="packages-grid" role="tabpanel" aria-label="Tour packages">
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
                ${ctaButton({ label: 'Enquire', enquire: { service: p.enquire_service, message: p.enquire_message, item: p.title } }, 'btn-pill-secondary')}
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
