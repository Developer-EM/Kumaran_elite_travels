import type { SiteContent } from '@/content/types';
import { html } from '../html';
import { DEFAULT_ENQUIRY_SERVICES, renderPage } from '../layout';
import { heroTitle, kbBannerMedia, resolveHeroText } from '../page-hero';
import { commitmentList, ctaBand, ctaButton, curve, filterBar, sectionIntro } from '../partials';
import { bannerImg, cardImg } from '../hero-image';
import { byOrder } from '@/lib/sort';
import { pageSeo } from '@/lib/seo';
import { serviceNodes } from '../json-ld';

/**
 * Hero tiles: the four main services. `slug` is the service card on this page the tile jumps
 * to; `fallback` is used when that service is not listed (and for the Tempo Traveller, which is
 * a vehicle on the Vehicles page, as in the Services menu's "Tempo & Bus Booking").
 */
const SERVICE_TILES = [
  { label: 'Taxi', icon: 'fas fa-taxi', slug: 'one-way-outstation-taxi', fallback: '#all-services' },
  { label: 'Tempo Traveller', icon: 'fas fa-shuttle-van', slug: null, fallback: '/vehicles#fleet-listing' },
  { label: 'Tourist Bus', icon: 'fas fa-bus', slug: 'corporate-travel-vehicle-rentals', fallback: '/vehicles#fleet-listing' },
  { label: 'Tour Packages', icon: 'fas fa-route', slug: 'tour-packages-customized-trips', fallback: '/packages' },
] as const;

export function renderServices(c: SiteContent): string {
  const list = c.services.filter((s) => s.show_on_services_page).sort(byOrder('sort_order'));
  const phone = c.contact.phones[0]?.display ?? '';

  // Hero tiles: a jump to the service's card below when it is listed, otherwise its page.
  const tileHref = (t: (typeof SERVICE_TILES)[number]) => (t.slug && list.some((s) => s.slug === t.slug) ? `#svc-${t.slug}` : t.fallback);

  const hero = resolveHeroText('services', c);
  const main = html`    <!-- HERO: slim banner + four service tiles -->
    <section class="sv-hero kb-hero">
      <div class="kb-banner">
        ${kbBannerMedia('services', c, () => bannerImg({ src: '/assets/hero_vehicle.jpg', alt: 'Kumaran Elite Travels Chauffeur Driven Taxi', className: 'kb-banner-img', sizes: '100vw', width: 1264, height: 848, naturalWidth: 1264 }))}
        <div class="kb-banner-shade" aria-hidden="true"></div>
        <div class="inner-container kb-banner-inner">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${hero.eyebrow}</span>
          </div>
          <h1 class="kb-title">${heroTitle(hero)}</h1>
          <p class="kb-lead">${hero.description}</p>
        </div>
      </div>
      <div class="inner-container">
        <ul class="sv-tiles" aria-label="Our main services">
${SERVICE_TILES.map(
  (t) => html`          <li>
            <a href="${tileHref(t)}" class="sv-tile">
              <span class="sv-tile-icon" aria-hidden="true"><i class="${t.icon}"></i></span>
              <span class="sv-tile-title">${t.label}</span>
              <i class="fas fa-arrow-right sv-tile-arrow" aria-hidden="true"></i>
            </a>
          </li>`,
)}
        </ul>
      </div>
    </section>

    <!-- ALL SERVICES SECTION -->
    <section class="page-section" id="all-services">
      <div class="inner-container">
${filterBar('TAILORED SOLUTIONS', 'Services Designed for Every Journey', '.service-editorial-card', 'Filter services', [
  ['all', 'All Services'],
  ['taxi', 'Taxi & Transfers'],
  ['tours', 'Tours & Stays'],
  ['group', 'Corporate & Groups'],
])}
        <div class="services-detail-grid">
${list.map(
  (s) => html`          <article class="service-editorial-card" id="svc-${s.slug}" data-category="${s.categories.join(' ')}">
            <div class="service-card-media">
              ${cardImg({ src: s.image, alt: s.image_alt, sizes: '(max-width: 767px) 90vw, (max-width: 1023px) 45vw, 360px', width: 360, height: 210 })}
              <span class="service-card-tag">${s.tag_label}</span>
            </div>
            <div class="service-card-body">
              <h3><a href="#svc-${s.slug}" class="ket-title-link">${s.title}</a></h3>
              <p>${s.summary}</p>
              <ul class="service-points">
${s.points.map((p) => html`                <li><i class="fas fa-check"></i> ${p}</li>`)}
              </ul>
              <div class="card-action-row">
                ${ctaButton(s.primary_cta, 'btn-pill-primary')}
                ${ctaButton(s.secondary_cta, 'btn-pill-secondary')}
              </div>
            </div>
          </article>
`,
)}        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: SERVICES TO CREAM PROCESS BAND -->
${curve('cream', 'M0,36 C420,0 1020,54 1440,14 L1440,54 L0,54 Z', '#FBFAF7')}
    <!-- HOW BOOKING WORKS -->
    <section class="page-section page-section--cream">
      <div class="inner-container">
${sectionIntro(
  'SIMPLE BOOKING',
  'From Enquiry to Pickup in Three Clear Steps',
  'Whether you book online via our taxi form or chat directly on WhatsApp, our Trichy dispatch team keeps every step straightforward.',
  { center: true },
)}
${commitmentList(
  [
    {
      kicker: 'Step 01',
      title: 'Share Your Route & Dates',
      text: 'Tell us your pickup point, destination, travel dates, and passenger count via our booking page, WhatsApp, or phone.',
    },
    {
      kicker: 'Step 02',
      title: 'Confirm Vehicle & Clear Quote',
      text: 'We recommend the right sedan, SUV, Innova Hycross, or Tempo Traveller with transparent fare details upfront.',
    },
    {
      kicker: 'Step 03',
      title: 'Relaxed, On-Time Journey',
      text: 'Your verified driver arrives on schedule with a clean, air-conditioned vehicle and 24/7 support throughout your trip.',
    },
  ],
  true,
)}      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,14 C460,54 980,0 1440,40 L1440,54 L0,54 Z', '#111113')}
${ctaBand(
  '24/7 BOOKING DESK',
  'Need a Custom Route or Immediate Taxi?',
  `Speak with our Trichy travel desk on ${phone} or submit your itinerary for a tailored response.`,
  [ctaButton({ label: 'Book Taxi Online', href: '/booking' }, 'btn-pill-gold'), ctaButton({ label: 'Contact Us', href: '/contact' }, 'btn-pill-light-outline')],
)}`;

  return renderPage({
    variant: 'inner',
    active: 'services',
    path: '/services',
    trail: [{ name: 'Services', path: '/services' }],
    jsonLd: serviceNodes(list),
    seo: pageSeo('services', c),
    contact: c.contact,
    announcement: c.announcement,
    main,
    enquiryServices: [...DEFAULT_ENQUIRY_SERVICES, 'Corporate Travel', 'Hotel Assistance'],
  });
}
