/**
 * Home hero: one full-bleed image with the site search bar near its bottom edge. The statistics
 * card (src/views/pages/home.ts) straddles that edge.
 *
 * Sizing (home.css "3. HERO"): the height follows the viewport, not the image — the first
 * screen below the header and announcement bar, within 420–780 px — so the image and the search
 * bar are always visible without scrolling. The image covers the hero (object-fit: cover).
 * Phones (≤ 767 px) use the optional phone image, or the same image cropped around an
 * admin-chosen focus point.
 */
import type { HeroSection, ImageSize } from '@/content/types';
import { html, safeUrl, type SafeHtml } from './html';
import { heroImage } from '@/lib/hero';
import { fallbackUrl, srcSet } from '@/lib/images';

/** Phone hero height (home.css: 65svh) — used to estimate the rendered image width for `sizes`. */
const MOBILE_HERO_VH = 65;

/** Phones without a phone image: horizontal focus of the crop. A number only: safe in style="". */
function focusVar(h: HeroSection): string {
  return h.image_mobile ? '' : `--hero-m-pos: ${h.image_mobile_focus}% 50%`;
}

/** `sizes` for the desktop image: full width; on phones (no phone image) the crop is height-led. */
function desktopSizes(size: ImageSize | null, hasMobileImage: boolean): string {
  if (hasMobileImage || !size) return '100vw';
  // Image covers a 65svh-tall hero: rendered width = 65vh × image ratio (wider than a portrait phone).
  return `(max-width: 767px) ${Math.ceil((MOBILE_HERO_VH * size.width) / size.height)}vh, 100vw`;
}

function renderPicture(h: HeroSection): SafeHtml {
  const src = safeUrl(heroImage(h));
  const size = h.image_size ?? null;
  const mobile = h.image_mobile ? safeUrl(h.image_mobile) : null;
  const mobileSize = h.image_mobile_size ?? null;
  const set = srcSet(src, size?.width);
  const dims = size ? html` width="${size.width}" height="${size.height}"` : '';

  const source = mobile
    ? html`<source media="(max-width: 767px)" srcset="${srcSet(mobile, mobileSize?.width) || mobile}" sizes="100vw"${
        mobileSize ? html` width="${mobileSize.width}" height="${mobileSize.height}"` : ''
      }>
          `
    : '';
  return html`<picture>
          ${source}<img class="ket-hero-img" src="${fallbackUrl(src, size?.width)}"${
            set ? html` srcset="${set}" sizes="${desktopSizes(size, Boolean(mobile))}"` : ''
          } alt="${h.image_alt}"${dims} fetchpriority="high" loading="eager">
        </picture>`;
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

export function renderHero(hero: HeroSection): SafeHtml {
  const style = focusVar(hero);
  return html`    <!-- HERO: one image (CMS: Home page → Hero) -->
    <h1 class="ket-sr-only">Kumaran Elite Travels — Tours and Travels</h1>
    <section class="home-hero" id="home"${style ? html` style="${style}"` : ''}>
      <div class="ket-hero-frame">
        ${renderPicture(hero)}
        ${renderSearch()}
      </div>
    </section>
`;
}
