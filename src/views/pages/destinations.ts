import type { SiteContent } from '@/content/types';
import { html } from '../html';
import { renderPage } from '../layout';
import { heroTitle, kbBannerMedia, resolveHeroText } from '../page-hero';
import { commitmentList, ctaBand, ctaButton, curve, filterBar, sectionIntro, withEnquireItem } from '../partials';
import { bannerImg, cardImg, heroImg } from '../hero-image';
import { byOrder } from '@/lib/sort';
import { pageSeo } from '@/lib/seo';
import { destinationNodes } from '../json-ld';

export function renderDestinations(c: SiteContent): string {
  const list = c.places.filter((p) => p.is_published).sort(byOrder('sort_order'));

  // Hero cards: the featured destinations (as on the home page), topped up from the full list.
  const featured = list.filter((p) => p.is_featured).sort(byOrder('featured_sort_order'));
  const heroCards = [...featured, ...list.filter((p) => !p.is_featured)].slice(0, 4);

  const hero = resolveHeroText('destinations', c);
  const main = html`    <!-- HERO: slim banner + destination cards overlapping its bottom edge -->
    <section class="ds-hero kb-hero">
      <div class="kb-banner">
        ${kbBannerMedia('destinations', c, () => bannerImg({ src: '/assets/munnar.jpg', alt: 'Munnar Hill Station Tea Valleys', className: 'kb-banner-img', sizes: '100vw', width: 1200, height: 896, naturalWidth: 1200 }))}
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
        <ul class="ds-cards" aria-label="Featured destinations">
${heroCards.map(
  (p) => html`          <li class="ds-card">
            <a href="#dest-${p.slug}" class="ds-card-link">
              ${heroImg({ src: p.image, alt: p.image_alt, className: 'ds-card-img', sizes: '(max-width: 600px) 80vw, (max-width: 1024px) 45vw, 300px', width: 600, height: 750 })}
              <span class="ds-card-shade" aria-hidden="true"></span>
              <span class="ds-card-text">
                <span class="ds-card-kicker">${p.kicker}</span>
                <span class="ds-card-name">${p.name}</span>
              </span>
            </a>
          </li>`,
)}
        </ul>
      </div>
    </section>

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
  (p) => html`          <article class="dest-editorial-card" id="dest-${p.slug}" data-category="${p.categories.join(' ')}">
            <div class="dest-card-media">
              ${cardImg({ src: p.image, alt: p.image_alt, sizes: '(max-width: 767px) 90vw, (max-width: 1023px) 45vw, 360px', width: 360, height: 247 })}
              <div class="dest-card-overlay"></div>
              <div class="dest-card-caption">
                <span>${p.kicker}</span>
                <h3><a href="#dest-${p.slug}" class="ket-title-link">${p.name}</a></h3>
              </div>
            </div>
            <div class="dest-card-body">
              <p>${p.summary}</p>
              <div class="card-action-row">
                ${ctaButton(p.primary_cta, 'btn-pill-primary')}
                ${ctaButton(withEnquireItem(p.secondary_cta, p.name), 'btn-pill-secondary')}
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
    pageType: 'CollectionPage',
    trail: [{ name: 'Destinations', path: '/destinations' }],
    jsonLd: destinationNodes(list),
    seo: pageSeo('destinations', c),
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
