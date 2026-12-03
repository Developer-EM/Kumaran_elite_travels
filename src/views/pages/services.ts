import type { SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { DEFAULT_ENQUIRY_SERVICES, renderPage } from '../layout';
import { breadcrumb, commitmentList, ctaBand, ctaButton, curve, filterBar, pageHero, sectionIntro } from '../partials';
import { byOrder } from '@/lib/sort';

export function renderServices(c: SiteContent): string {
  const list = c.services.filter((s) => s.show_on_services_page).sort(byOrder('sort_order'));
  const phone = c.contact.phones[0]?.display ?? '';

  const main = html`${pageHero({
    breadcrumb: breadcrumb('Services'),
    eyebrow: 'WHAT WE OFFER',
    title: 'Complete Travel & *Taxi Services* in Trichy',
    description:
      'From punctual Trichy International Airport transfers and fixed-rate one-way drops to customized South India tour packages, hotel assistance, corporate transport, and group vehicle rentals.',
    actions: [
      ctaButton({ label: 'Book a Taxi Now', href: '/booking', icon: 'fas fa-arrow-right' }, 'btn-pill-primary'),
      ctaButton({ label: 'Request Custom Quote', enquire: { service: 'South India Tour Package' } }, 'btn-pill-secondary'),
    ],
    meta: [
      { icon: 'fas fa-plane-arrival', text: 'Trichy Airport Pickups' },
      { icon: 'fas fa-route', text: '120+ Cities Covered' },
      { icon: 'fas fa-clock', text: '24/7 Dispatch' },
    ],
    image: '/assets/hero_vehicle.jpg',
    imageAlt: 'Kumaran Elite Travels Chauffeur Driven Taxi',
    insetImage: '/assets/munnar.jpg',
    insetAlt: 'South India Customized Tour',
  })}
    <!-- CURVED TRANSITION: HERO TO SERVICES CATALOG -->
${curve('warm-to-white', 'M0,16 C400,54 1040,0 1440,32 L1440,54 L0,54 Z', '#FFFFFF')}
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
  (s) => html`          <article class="service-editorial-card" data-category="${s.categories.join(' ')}">
            <div class="service-card-media">
              <img src="${safeUrl(s.image)}" alt="${s.image_alt}" loading="lazy">
              <span class="service-card-tag">${s.tag_label}</span>
            </div>
            <div class="service-card-body">
              <h3><a href="/services/${s.slug}" class="ket-title-link">${s.title}</a></h3>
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
    seo: c.seo.services,
    contact: c.contact,
    announcement: c.announcement,
    main,
    enquiryServices: [...DEFAULT_ENQUIRY_SERVICES, 'Corporate Travel', 'Hotel Assistance'],
  });
}
