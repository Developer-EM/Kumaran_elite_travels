import type { SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, commitmentList, ctaBand, ctaButton, curve, filterBar, pageHero, sectionIntro } from '../partials';
import { byOrder } from '@/lib/sort';

export function renderDestinations(c: SiteContent): string {
  const list = c.places.filter((p) => p.is_published).sort(byOrder('sort_order'));

  const main = html`${pageHero({
    breadcrumb: breadcrumb('Destinations'),
    eyebrow: 'EXPLORE SOUTH INDIA',
    title: 'Scenic Hills, Sacred Cities & *Coastal* Gateways',
    description:
      'Travel comfortably from Trichy across more than 120 South Indian cities — from misty tea sanctuaries in the Western Ghats to timeless temple corridors and ocean horizons.',
    actions: [
      ctaButton({ label: 'Explore Tour Packages', href: '/packages', icon: 'fas fa-arrow-right' }, 'btn-pill-primary'),
      ctaButton({ label: 'Book Outstation Cab', href: '/booking?service=outstation' }, 'btn-pill-secondary'),
    ],
    meta: [
      { icon: 'fas fa-map-marked-alt', text: '120+ Cities Covered' },
      { icon: 'fas fa-mountain', text: 'Nilgiris & Western Ghats' },
      { icon: 'fas fa-gopuram', text: 'Tamil Nadu Temple Circuits' },
    ],
    image: '/assets/munnar.jpg',
    imageAlt: 'Munnar Hill Station Tea Valleys',
    insetImage: '/assets/rameswaram.jpg',
    insetAlt: 'Rameswaram Spiritual Gateway',
  })}
    <!-- CURVED TRANSITION -->
${curve('warm-to-white', 'M0,18 C400,54 1040,0 1440,34 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- DESTINATION COLLECTIONS -->
    <section class="page-section" id="destination-collections">
      <div class="inner-container">
${filterBar('REGIONAL HIGHLIGHTS', 'Destinations Across Tamil Nadu & Beyond', '.dest-editorial-card', 'Filter destinations', [
  ['all', 'All Destinations'],
  ['hills', 'Hill Stations'],
  ['sacred', 'Sacred & Heritage'],
  ['coastal', 'Coastal & Cities'],
])}
        <div class="dest-feature-grid">
${list.map(
  (p) => html`          <article class="dest-editorial-card" data-category="${p.categories.join(' ')}">
            <div class="dest-card-media">
              <img src="${safeUrl(p.image)}" alt="${p.image_alt}" loading="lazy">
              <div class="dest-card-overlay"></div>
              <div class="dest-card-caption">
                <span>${p.kicker}</span>
                <h3><a href="/destinations/${p.slug}" class="ket-title-link">${p.name}</a></h3>
              </div>
            </div>
            <div class="dest-card-body">
              <p>${p.summary}</p>
              <div class="card-action-row">
                ${ctaButton(p.primary_cta, 'btn-pill-primary')}
                ${ctaButton(p.secondary_cta, 'btn-pill-secondary')}
              </div>
            </div>
          </article>
`,
)}        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO CREAM -->
${curve('cream', 'M0,34 C480,0 960,54 1440,14 L1440,54 L0,54 Z', '#FBFAF7')}
    <!-- REGIONAL COLLECTIONS OVERVIEW -->
    <section class="page-section page-section--cream">
      <div class="inner-container">
${sectionIntro(
  'CIRCUIT COLLECTIONS',
  'Connect Multiple Destinations Seamlessly',
  'Operating from Tiruchirappalli puts major Tamil Nadu and Kerala destinations within comfortable driving reach.',
  { center: true },
)}
${commitmentList(
  [
    {
      kicker: 'Collection 01',
      title: 'Hill Station Escapes',
      text: 'Ooty, Kodaikanal, Munnar, and the Nilgiris — ideal for cool-weather family holidays and scenic multi-day road trips.',
    },
    {
      kicker: 'Collection 02',
      title: 'Sacred Temple Circuits',
      text: 'Madurai, Rameswaram, and Tamil Nadu Heritage corridors guided by drivers familiar with local temple schedules.',
    },
    {
      kicker: 'Collection 03',
      title: 'City & Airport Connections',
      text: 'Reliable transfers linking Trichy International Airport with Chennai, Coimbatore, Madurai, and regional destinations.',
    },
  ],
  true,
)}      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,16 C460,54 980,0 1440,38 L1440,54 L0,54 Z', '#111113')}
${ctaBand('TRAVEL FROM TRICHY', 'Ready to Explore South India?', 'Choose a curated tour package or book an outstation cab tailored to your destination list.', [
  ctaButton({ label: 'View Tour Packages', href: '/packages' }, 'btn-pill-gold'),
  ctaButton({ label: 'View All Services', href: '/services' }, 'btn-pill-light-outline'),
])}`;

  return renderPage({
    variant: 'inner',
    active: 'destinations',
    path: '/destinations',
    seo: c.seo.destinations,
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
