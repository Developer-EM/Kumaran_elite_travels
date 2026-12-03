import type { SiteContent } from '@/content/types';
import { html, safeUrl } from '../html';
import { renderPage } from '../layout';
import { breadcrumb, ctaBand, ctaButton, curve, pageHero } from '../partials';

export function renderAbout(c: SiteContent): string {
  const a = c.about;
  const phone = c.contact.phones[0]?.display ?? '';

  const main = html`${pageHero({
    breadcrumb: breadcrumb('About Us'),
    eyebrow: a.hero.eyebrow,
    title: a.hero.title,
    description: a.hero.description,
    actions: [ctaButton(a.hero.actions[0], 'btn-pill-primary'), ctaButton(a.hero.actions[1], 'btn-pill-secondary')],
    meta: a.hero.meta,
    image: a.hero.image,
    imageAlt: a.hero.image_alt,
    insetImage: a.hero.inset_image,
    insetAlt: a.hero.inset_image_alt,
    badge: { title: a.hero.badge_title, subtitle: a.hero.badge_subtitle },
  })}
    <!-- CURVED TRANSITION: HERO TO STATS -->
${curve('warm-to-white', 'M0,18 C360,54 1080,0 1440,36 L1440,54 L0,54 Z', '#111113')}
    <!-- VERIFIED STATISTICS STRIP -->
    <section class="stats-strip" id="statsStrip" aria-label="Company statistics">
      <div class="stats-strip-inner">
${c.stats.map(
  (s, i) => html`${i > 0 ? html`        <div class="stats-strip-divider"></div>
` : ''}        <div class="stats-strip-item">
          <div class="ss-number" data-target="${s.value}" data-suffix="${s.suffix}">${s.value.toLocaleString('en-US')}${s.suffix}</div>
          <div class="ss-label">${s.label}</div>
        </div>`,
)}
      </div>
    </section>

    <!-- CURVED TRANSITION: STATS TO STORY -->
${curve('dark-to-white', 'M0,0 C420,48 1020,48 1440,0 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- BRAND STORY SECTION -->
    <section class="page-section">
      <div class="inner-container">
        <div class="story-split">
          <div class="story-image-stack">
            <div class="story-image-curved">
              <img src="${safeUrl(a.story.image)}" alt="${a.story.image_alt}" loading="lazy">
            </div>
            <div class="story-since-pill">
              <strong>${a.story.pill_title}</strong>
              <span>${a.story.pill_subtitle}</span>
            </div>
          </div>

          <div class="story-prose">
            <div class="section-eyebrow eyebrow-gold">
              <span class="eyebrow-line"></span>
              <span class="eyebrow-text">${a.story.eyebrow}</span>
            </div>
            <h2 class="section-title-serif">${a.story.title}</h2>
${a.story.paragraphs.map((p) => html`            <p>${p}</p>`)}
            <div class="page-hero-actions ket-mt-22">
              ${ctaButton(a.story.actions[0], 'btn-pill-primary')}
              ${ctaButton(a.story.actions[1], 'btn-pill-secondary')}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: STORY TO MISSION & VISION -->
${curve('cream', 'M0,34 C480,0 960,54 1440,14 L1440,54 L0,54 Z', '#FBFAF7')}
    <!-- MISSION & VISION -->
    <section class="page-section page-section--cream">
      <div class="inner-container">
        <div class="section-intro section-intro--center">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.purpose.eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${a.purpose.title}</h2>
          <p class="section-lead">${a.purpose.lead}</p>
        </div>

        <div class="mission-vision-grid">
${a.purpose.panels.map(
  (p) => html`          <div class="editorial-panel">
            <div class="panel-icon-circle"><i class="${p.icon}"></i></div>
            <h3>${p.title}</h3>
            <p>${p.text}</p>
          </div>`,
)}
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO WHITE -->
${curve('cream-to-white', 'M0,12 C380,52 1060,0 1440,32 L1440,54 L0,54 Z', '#FFFFFF')}
    <!-- WHY CHOOSE KUMARAN ELITE TRAVELS -->
    <section class="page-section">
      <div class="inner-container">
        <div class="section-intro">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.why.eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${a.why.title}</h2>
          <p class="section-lead">${a.why.lead}</p>
        </div>

        <div class="pillars-grid">
${a.why.pillars.map(
  (p) => html`          <div class="pillar-card">
            <div class="panel-icon-circle"><i class="${p.icon}"></i></div>
            <h3>${p.title}</h3>
            <p>${p.text}</p>
          </div>`,
)}
        </div>

        <div class="commitment-list">
${a.why.commitments.map(
  (i) => html`          <div class="commitment-item">
            <span>${i.kicker}</span>
            <h3>${i.title}</h3>
            <p>${i.text}</p>
          </div>`,
)}
        </div>
      </div>
    </section>

    <!-- CURVED TRANSITION: WHITE TO DARK CTA -->
${curve('white-to-dark', 'M0,40 C460,0 980,54 1440,12 L1440,54 L0,54 Z', '#111113')}
${ctaBand(a.cta.eyebrow, a.cta.title, a.cta.text.replace('{phone}', phone), [
  ctaButton(a.cta.actions[0], 'btn-pill-gold'),
  ctaButton(a.cta.actions[1], 'btn-pill-light-outline'),
])}`;

  return renderPage({
    variant: 'inner',
    active: 'about',
    path: '/about',
    seo: c.seo.about,
    contact: c.contact,
    announcement: c.announcement,
    main,
  });
}
