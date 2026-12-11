import type { SiteContent } from '@/content/types';
import { html, richTitle, safeUrl } from '../html';
import { renderPage } from '../layout';
import { ctaBand, ctaButton, curve } from '../partials';
import { FALLBACK_ABOUT_BANNER_IMAGE } from '@/lib/about-banner';
import { bannerMedia, pageHeroShown, resolvePageHero } from '../page-hero';
import { fallbackUrl, srcSet } from '@/lib/images';

export function renderAbout(c: SiteContent): string {
  const a = c.about;
  const banner = resolvePageHero('about', c);
  const phone = c.contact.phones[0]?.display ?? '';
  const storySrc = safeUrl(a.story.image);
  const storySet = srcSet(storySrc);
  const storyFallback = storySet ? fallbackUrl(storySrc, 1200) : storySrc;

  const main = html`    <!-- BANNER: one image or a slideshow (admin: About page → Page hero) -->
    <section class="about-banner">
      ${pageHeroShown('about', c) ? bannerMedia(banner, { id: 'aboutBannerSlides', fallback: a.hero.image || FALLBACK_ABOUT_BANNER_IMAGE }) : ''}
      <div class="about-banner-shade" aria-hidden="true"></div>
      <div class="inner-container about-banner-inner">
        <div class="about-banner-copy">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.hero.eyebrow}</span>
          </div>
          <h1 class="about-banner-title">${richTitle(a.hero.title)}</h1>
        </div>
      </div>
    </section>

    <!-- STORY: a full-width image as tall as the banner (shared height, pages.css), then the text -->
    <section class="about-story">
      <div class="about-story-figure">
        <img src="${storyFallback}"${storySet ? html` srcset="${storySet}" sizes="100vw"` : ''} alt="${a.story.image_alt}" width="1200" height="900" loading="eager" decoding="async">
        <div class="story-since-pill">
          <strong>${a.story.pill_title}</strong>
          <span>${a.story.pill_subtitle}</span>
        </div>
      </div>

      <div class="inner-container about-story-body">
        <div class="story-prose about-story-copy">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.story.eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${a.story.title}</h2>
          <div class="about-story-text">
${a.story.paragraphs.map((p) => html`            <p>${p}</p>`)}
          </div>
          <div class="page-hero-actions about-story-actions">
            ${ctaButton(a.story.actions[0], 'btn-pill-primary')}
            ${ctaButton(a.story.actions[1], 'btn-pill-secondary')}
          </div>
        </div>

        <!-- Intro text and buttons (CMS: About → Hero). Kept for the editor; hidden because the
             story above says the same and the closing call to action has the same two links. -->
        <div class="about-intro-box">
          <p class="page-hero-desc">${a.hero.description}</p>
          <div class="page-hero-actions">
            ${ctaButton(a.hero.actions[0], 'btn-pill-primary')}
            ${ctaButton(a.hero.actions[1], 'btn-pill-secondary')}
          </div>
        </div>
      </div>
    </section>
${
  a.hero.meta.length
    ? html`
    <!-- TRUST STRIP: the hero highlights in one slim row -->
    <section class="about-trust">
      <div class="inner-container">
        <ul class="page-hero-meta about-trust-list">
${a.hero.meta.map((m) => html`          <li class="hero-meta-item"><i class="${m.icon}" aria-hidden="true"></i> ${m.text}</li>`)}
        </ul>
      </div>
    </section>
`
    : ''
}
    <!-- WHY CHOOSE US: centred intro, four open columns between hairlines -->
    <section class="page-section page-section--cream about-section about-why">
      <div class="inner-container">
        <div class="section-intro section-intro--center about-why-intro">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.why.eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${a.why.title}</h2>
          <p class="section-lead">${a.why.lead}</p>
        </div>

        <ol class="why-list">
${a.why.pillars.map(
  (p, i) => html`          <li class="why-row">
            <div class="panel-icon-circle"><i class="${p.icon}" aria-hidden="true"></i></div>
            <span class="why-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
            <div class="why-text">
              <h3>${p.title}</h3>
              <p>${p.text}</p>
            </div>
          </li>`,
)}
        </ol>
      </div>
    </section>

    <!-- VISION & MISSION: dark band, two open columns split by a hairline -->
    <section class="page-section page-section--dark about-section about-purpose">
      <div class="inner-container">
        <div class="section-intro section-intro--center">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${a.purpose.eyebrow}</span>
          </div>
          <h2 class="section-title-serif">${a.purpose.title}</h2>
          <p class="section-lead">${a.purpose.lead}</p>
        </div>

        <div class="mv-panel">
${a.purpose.panels.map(
  (p) => html`          <div class="mv-half">
            <div class="mv-head">
              <div class="panel-icon-circle"><i class="${p.icon}" aria-hidden="true"></i></div>
              <h3>${p.title}</h3>
            </div>
            <p>${p.text}</p>
          </div>`,
)}
        </div>
      </div>
    </section>

    <!-- OUR STANDARDS: an editorial list, one full-width row each (number / title / text) -->
    <section class="page-section page-section--cream about-section about-standards">
      <div class="inner-container">
        <h2 class="section-eyebrow eyebrow-gold about-standards-label" id="aboutStandardsLabel">
          <span class="eyebrow-line"></span>
          <span class="eyebrow-text">Our Standards</span>
        </h2>
        <ol class="about-commit-list" aria-labelledby="aboutStandardsLabel">
${a.why.commitments.map(
  (item, i) => html`          <li class="about-commit-row">
            <span class="about-commit-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
            <div class="about-commit-head">
              <span class="about-commit-kicker">${item.kicker}</span>
              <h3>${item.title}</h3>
            </div>
            <p>${item.text}</p>
          </li>`,
)}
        </ol>
      </div>
    </section>

    <!-- CURVED TRANSITION: CREAM TO DARK CTA -->
${curve('cream-to-dark', 'M0,40 C460,0 980,54 1440,12 L1440,54 L0,54 Z', '#111113')}
    <div class="about-cta">
${ctaBand(a.cta.eyebrow, a.cta.title, a.cta.text.replace('{phone}', phone), [
  ctaButton(a.cta.actions[0], 'btn-pill-gold'),
  ctaButton(a.cta.actions[1], 'btn-pill-light-outline'),
])}    </div>`;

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
