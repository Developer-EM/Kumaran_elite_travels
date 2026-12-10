import type { AboutBanner, ImageSize, SiteContent } from '@/content/types';
import { html, richTitle, safeUrl, type SafeHtml } from '../html';
import { avifSource } from '../hero-image';
import { renderPage } from '../layout';
import { ctaBand, ctaButton, curve } from '../partials';
import { normalizeAboutBanner } from '@/lib/about-banner';
import { fallbackUrl, srcSet } from '@/lib/images';

const dims = (size: ImageSize | null | undefined): SafeHtml | '' => (size ? html` width="${size.width}" height="${size.height}"` : '');

/**
 * One banner image. The first is loaded at once with high priority; the other slides carry their
 * URLs in data-* attributes and pages.js loads them after the page has loaded.
 */
function bannerImage(o: {
  src: string;
  alt: string;
  size?: ImageSize | null;
  mobile?: string | null;
  mobileSize?: ImageSize | null;
  first: boolean;
}): SafeHtml {
  const src = safeUrl(o.src);
  const set = srcSet(src, o.size?.width);
  const fallback = fallbackUrl(src, o.size?.width);
  const mobile = o.mobile ? safeUrl(o.mobile) : null;
  const source = mobile
    ? html`<source media="(max-width: 767px)" srcset="${srcSet(mobile, o.mobileSize?.width) || mobile}" sizes="100vw"${dims(o.mobileSize)}>`
    : '';
  const img = o.first
    ? html`<img class="about-banner-img" src="${fallback}"${set ? html` srcset="${set}" sizes="100vw"` : ''} alt="${o.alt}"${dims(o.size)} fetchpriority="high" loading="eager">`
    : html`<img class="about-banner-img" data-src="${fallback}"${set ? html` data-srcset="${set}" sizes="100vw"` : ''} alt="${o.alt}"${dims(o.size)} decoding="async">`;
  return html`<picture>${source}${o.first ? avifSource(src, o.size?.width, '100vw') : ''}${img}</picture>`;
}

function bannerMedia(b: AboutBanner): SafeHtml {
  if (b.mode !== 'slideshow') {
    return html`<div class="about-banner-media">
        <div class="about-banner-slide is-active">${bannerImage({
          src: b.image,
          alt: b.image_alt,
          size: b.image_size,
          mobile: b.image_mobile,
          mobileSize: b.image_mobile_size,
          first: true,
        })}</div>
      </div>`;
  }
  const n = b.slides.length;
  return html`<div class="about-banner-media" id="aboutBannerSlides" data-interval="${b.interval}">
${b.slides.map(
  (s, i) => html`        <div class="about-banner-slide${i === 0 ? ' is-active' : ''}"${i === 0 ? '' : html` aria-hidden="true"`}>${bannerImage({
    src: s.image,
    alt: s.alt,
    size: s.size,
    first: i === 0,
  })}</div>`,
)}
      </div>
      <div class="about-banner-dots" role="group" aria-label="Banner slides" hidden>
${b.slides.map(
  (_, i) =>
    html`        <button type="button" class="about-banner-dot" aria-label="Show slide ${i + 1} of ${n}" aria-pressed="${i === 0 ? 'true' : 'false'}"></button>`,
)}
      </div>`;
}

export function renderAbout(c: SiteContent): string {
  const a = c.about;
  const banner = a.banner ?? normalizeAboutBanner(a);
  const phone = c.contact.phones[0]?.display ?? '';
  const storySrc = safeUrl(a.story.image);
  const storySet = srcSet(storySrc);
  const storyFallback = storySet ? fallbackUrl(storySrc, 1200) : storySrc;

  const main = html`    <!-- BANNER: one image or a slideshow (CMS: About page → Banner) -->
    <section class="about-banner">
      ${bannerMedia(banner)}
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
