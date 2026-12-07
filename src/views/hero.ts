/**
 * Home hero: one image under a dark overlay, with the visible page title and the site search bar
 * centred on it. The next section starts right below its straight bottom edge.
 *
 * Sizing (home.css "3. HERO"): the height follows the viewport, not the image — the first screen
 * below the header and announcement bar (within 520–960 px); on phones (≤ 600 px) about 72svh,
 * within 460–620 px — so the title and the search bar are always visible without scrolling.
 * The image covers the hero (object-fit: cover).
 * Phones (≤ 767 px) use the optional phone image, or the same image cropped around an
 * admin-chosen focus point.
 */
import type { HeroSection, ImageSize } from '@/content/types';
import { html, safeUrl, type SafeHtml } from './html';
import { heroImage } from '@/lib/hero';
import { fallbackUrl, srcSet } from '@/lib/images';

/** Hero heights (home.css): ≤ 600 px about 72svh, 601–767 px the first screen — used to estimate the rendered image width for `sizes`. */
const PHONE_HERO_VH = 72;
const SMALL_TABLET_HERO_VH = 100;

/** Phones without a phone image: horizontal focus of the crop. A number only: safe in style="". */
function focusVar(h: HeroSection): string {
  return h.image_mobile ? '' : `--hero-m-pos: ${h.image_mobile_focus}% 50%`;
}

/** `sizes` for the desktop image: full width; on phones (no phone image) the crop is height-led. */
function desktopSizes(size: ImageSize | null, hasMobileImage: boolean): string {
  if (hasMobileImage || !size) return '100vw';
  // Image covers a height-led hero: rendered width = hero height × image ratio (wider than a portrait phone).
  const vh = (heroVh: number) => Math.ceil((heroVh * size.width) / size.height);
  return `(max-width: 600px) ${vh(PHONE_HERO_VH)}vh, (max-width: 767px) ${vh(SMALL_TABLET_HERO_VH)}vh, 100vw`;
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
  return html`    <!-- HERO: one full-screen image (CMS: Home page → Hero), visible title and search -->
    <section class="home-hero" id="home"${style ? html` style="${style}"` : ''}>
      <div class="ket-hero-frame">
        ${renderPicture(hero)}
      </div>
      <div class="ket-hero-shade" aria-hidden="true"></div>
      <div class="ket-hero-content">
        <h1 class="ket-hero-title" id="homeHeroTitle">Kumaran Elite Travels<span class="ket-sr-only"> — </span><span class="ket-hero-sub">Tours and Travels</span></h1>
        ${renderSearch()}
      </div>
    </section>
`;
}
