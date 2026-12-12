/**
 * Home hero: a rounded banner card (carousel) with the visible page title in the middle and the
 * site search bar as a white pill at the bottom centre.
 *
 * Slides: slide 1 is always the hero image (CMS: Home page → Hero), with its optional phone
 * image or focus-point crop. Extra slides come from Home page → Hero slides (page_content
 * "home_sections".hero_slides). With one slide there are no arrows, dots or carousel roles.
 *
 * Sizing (home.css "3. HERO"): the card's height follows the viewport (70svh, 460–720 px; phones
 * at least 420 px), not the image, and every image covers the card (object-fit: cover), so the
 * layout never shifts while images load. Only slide 1 loads at once (high priority); the others
 * carry data-src and are loaded by home.js after the page has loaded.
 */
import type { HeroSection, ImageSize } from '@/content/types';
import type { HeroSlide } from '@/lib/home-sections';
import { html, safeUrl, type SafeHtml } from './html';
import { heroImage } from '@/lib/hero';
import { avifSrcSet, fallbackUrl, srcSet } from '@/lib/images';
import { avifSource } from './hero-image';

/** Card height on phones (home.css, ≤ 767 px: 70svh) — used to estimate the rendered width for `sizes`. */
const PHONE_HERO_VH = 70;
/** The card's width: the viewport minus its side margins (24 px each side; 12 px on phones). */
const CARD_SIZES = '(max-width: 767px) calc(100vw - 24px), calc(100vw - 48px)';
/** Extra slides of unknown size: width/height only give the box's shape (the CSS crops). */
const SLIDE_BOX = { width: 1920, height: 1080 };

const CHEVRON_LEFT = html`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>`;
const CHEVRON_RIGHT = html`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m9 18 6-6-6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>`;

/**
 * Ministry of Tourism logo: a small white chip in the card's top-left corner, the same on every
 * slide (it sits outside the slides). Branding set in code, not in the admin. The 2x file is the
 * original logo resized (public/assets/ministry-of-tourism.png is the untouched original); width
 * and height give its ratio, so nothing moves while it loads. Normal priority: the first slide's
 * image comes first in the page and is preloaded with high priority.
 */
const MINISTRY_LOGO = html`<div class="ket-hero-mot"><img src="/assets/ministry-of-tourism@2x.png" alt="Ministry of Tourism, Government of India" width="285" height="140" decoding="async"></div>`;

/** Phones without a phone image: horizontal focus of the crop. A number only: safe in style="". */
function focusVar(h: HeroSection): string {
  return h.image_mobile ? '' : `--hero-m-pos: ${h.image_mobile_focus}% 50%`;
}

/** `sizes` for slide 1: the card's width; on phones (no phone image) the crop is height-led. */
function desktopSizes(size: ImageSize | null, hasMobileImage: boolean): string {
  if (hasMobileImage || !size) return CARD_SIZES;
  // Image covers a height-led card: rendered width = card height × image ratio (wider than a portrait phone).
  const vh = Math.ceil((PHONE_HERO_VH * size.width) / size.height);
  return `(max-width: 767px) ${vh}vh, calc(100vw - 48px)`;
}

/** Slide 1: the hero image, loaded at once with high priority. */
function renderPicture(h: HeroSection): SafeHtml {
  const src = safeUrl(heroImage(h));
  const size = h.image_size ?? null;
  const mobile = h.image_mobile ? safeUrl(h.image_mobile) : null;
  const mobileSize = h.image_mobile_size ?? null;
  const set = srcSet(src, size?.width);
  const dims = size ? html` width="${size.width}" height="${size.height}"` : html` width="${SLIDE_BOX.width}" height="${SLIDE_BOX.height}"`;

  const source = mobile
    ? html`<source media="(max-width: 767px)" srcset="${srcSet(mobile, mobileSize?.width) || mobile}" sizes="calc(100vw - 24px)"${
        mobileSize ? html` width="${mobileSize.width}" height="${mobileSize.height}"` : ''
      }>
            `
    : '';
  return html`<picture>
            ${source}${avifSource(src, size?.width, desktopSizes(size, Boolean(mobile)))}<img class="ket-hero-img" src="${fallbackUrl(src, size?.width)}"${
              set ? html` srcset="${set}" sizes="${desktopSizes(size, Boolean(mobile))}"` : ''
            } alt="${h.image_alt}"${dims} fetchpriority="high" loading="eager">
          </picture>`;
}

/**
 * <link rel="preload"> for slide 1 only, for the page <head>. Same URLs, srcset and sizes as the
 * <picture>, so the browser reuses the preloaded file. Slides 2+ are never preloaded.
 */
export function renderHeroPreload(h: HeroSection): SafeHtml {
  const src = safeUrl(heroImage(h));
  const size = h.image_size ?? null;
  const mobile = h.image_mobile ? safeUrl(h.image_mobile) : null;
  // The AVIF versions when there are any: the <picture> picks them first. `type` makes a browser
  // without AVIF skip the preload (it then loads the WebP from the <picture>).
  const avif = avifSrcSet(src, size?.width);
  const link = (href: string, set: string, sizes: string, media: string, type = '') =>
    html`  <link rel="preload" as="image"${type ? html` type="${type}"` : ''} href="${href}"${set ? html` imagesrcset="${set}" imagesizes="${sizes}"` : ''}${media ? html` media="${media}"` : ''} fetchpriority="high">
`;
  const desktop = link(
    avif ? fallbackUrl(src, size?.width).replace(/\.webp$/, '.avif') : fallbackUrl(src, size?.width),
    avif || srcSet(src, size?.width),
    desktopSizes(size, Boolean(mobile)),
    mobile ? '(min-width: 768px)' : '',
    avif ? 'image/avif' : '',
  );
  if (!mobile) return desktop;
  const mobileSize = h.image_mobile_size ?? null;
  const mobileSet = srcSet(mobile, mobileSize?.width);
  // The <source> has no fallback src: the browser picks from its srcset (or the plain URL).
  return html`${link(mobileSet ? fallbackUrl(mobile, mobileSize?.width) : mobile, mobileSet, 'calc(100vw - 24px)', '(max-width: 767px)')}${desktop}`;
}

/** Slides 2+: no src until home.js loads them (after the page has loaded, or when shown). */
function renderLazyImage(s: HeroSlide): SafeHtml {
  const src = safeUrl(s.image);
  const set = srcSet(src);
  return html`<img class="ket-hero-img" data-src="${fallbackUrl(src)}"${set ? html` data-srcset="${set}" sizes="${CARD_SIZES}"` : ''} alt="${s.alt}" width="${SLIDE_BOX.width}" height="${SLIDE_BOX.height}" loading="lazy" decoding="async">`;
}

/**
 * Search bar: a real GET form, so it also works without JavaScript (/packages?search=…).
 * home.js trims the term, ignores an empty search and encodes the query.
 */
function renderSearch(): SafeHtml {
  return html`<form class="ket-hero-search" id="heroSearch" role="search" action="/packages" method="get">
          <label class="ket-sr-only" for="heroSearchInput">Search destinations and tour packages</label>
          <svg class="ket-hero-search-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"></circle><path d="m20 20-4.2-4.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>
          <input class="ket-hero-search-input" id="heroSearchInput" type="search" name="search" placeholder="Search destinations, packages..." autocomplete="off" enterkeyhint="search" maxlength="100">
          <button class="ket-hero-search-btn" type="submit">Search</button>
        </form>`;
}

function renderControls(count: number): SafeHtml {
  const dots = Array.from({ length: count }, (_, i) =>
    html`<button type="button" class="ket-hero-dot" data-slide="${i}" aria-label="Show slide ${i + 1} of ${count}" aria-pressed="${i === 0 ? 'true' : 'false'}"><span aria-hidden="true"></span></button>`,
  );
  return html`<div class="ket-hero-controls">
          <button type="button" class="ket-hero-arrow ket-hero-arrow--prev" id="heroPrev" aria-controls="heroSlides" aria-label="Previous slide">${CHEVRON_LEFT}</button>
          <div class="ket-hero-dots" role="group" aria-label="Choose a slide">${dots}</div>
          <button type="button" class="ket-hero-arrow ket-hero-arrow--next" id="heroNext" aria-controls="heroSlides" aria-label="Next slide">${CHEVRON_RIGHT}</button>
        </div>`;
}

export function renderHero(hero: HeroSection, extraSlides: HeroSlide[] = []): SafeHtml {
  const count = 1 + extraSlides.length;
  const multi = count > 1;
  const style = focusVar(hero);
  const slideAttrs = (i: number) =>
    multi ? html` role="group" aria-roledescription="slide" aria-label="${i + 1} of ${count}"${i > 0 ? html` aria-hidden="true"` : ''}` : '';
  const caption = (text: string) => (text ? html`
            <p class="ket-hero-caption">${text}</p>` : '');

  return html`    <!-- HERO: rounded banner carousel (CMS: Home page → Hero, Hero slides), visible title and search -->
    <section class="home-hero" id="home"${style ? html` style="${style}"` : ''}>
      <div class="ket-hero-banner${multi ? ' is-carousel' : ''}" id="heroCarousel"${
        multi ? html` role="region" aria-roledescription="carousel" aria-label="Featured journeys" data-interval="5"` : ''
      }>
        <div class="ket-hero-slides" id="heroSlides"${multi ? html` aria-live="off"` : ''}>
          <div class="ket-hero-slide is-active"${slideAttrs(0)}>
          ${renderPicture(hero)}
          </div>
${extraSlides.map(
  (s, n) => html`          <div class="ket-hero-slide"${slideAttrs(n + 1)}>
            ${renderLazyImage(s)}${caption(s.heading)}
          </div>
`,
)}        </div>
        <div class="ket-hero-shade" aria-hidden="true"></div>
        ${MINISTRY_LOGO}
        <div class="ket-hero-content">
          <h1 class="ket-hero-title" id="homeHeroTitle">Kumaran Elite Travels<span class="ket-sr-only"> — </span><span class="ket-hero-sub">Tours and Travels</span></h1>
        </div>
        ${renderSearch()}
${multi ? html`        ${renderControls(count)}
` : ''}      </div>
    </section>
`;
}
