/**
 * Home hero: one image, never drawn larger than the file itself, with the site search bar near
 * its bottom and a curved bottom edge that flows into the black statistics strip.
 *
 * Sizing (home.css "3. HERO"): the image frame takes the image's own aspect ratio and is at most
 * as wide as the image's natural width, so the hero is exactly the image's size or smaller —
 * never enlarged. Wider screens show the page background on both sides. Phones (≤ 767 px) use
 * the optional phone image, or crop the same image to 4:5 around an admin-chosen focus point.
 */
import type { HeroSection, ImageSize } from '@/content/types';
import { html, safeUrl, type SafeHtml } from './html';
import { heroImage } from '@/lib/hero';
import { fallbackUrl, srcSet } from '@/lib/images';

/** Must match the stats strip background (home.css: .stats-strip { background: #000 }). */
const CURVE_FILL = '#000000';
/** Phones without a phone image: the frame is cropped to this ratio (width / height). */
const MOBILE_RATIO = [4, 5] as const;

const px = (n: number) => `${Math.round(n)}px`;

/** CSS custom properties that size the frame (consumed by home.css). Numbers only: safe in style="". */
function sizeVars(h: HeroSection, size: ImageSize | null, mobile: ImageSize | null): string {
  const vars: string[] = [];
  if (size) vars.push(`--hero-w: ${px(size.width)}`, `--hero-h: ${px(size.height)}`, `--hero-ar: ${size.width} / ${size.height}`);
  if (h.image_mobile && mobile) {
    vars.push(`--hero-m-w: ${px(mobile.width)}`, `--hero-m-h: ${px(mobile.height)}`, `--hero-m-ar: ${mobile.width} / ${mobile.height}`);
  } else if (!h.image_mobile) {
    vars.push(`--hero-m-ar: ${MOBILE_RATIO[0]} / ${MOBILE_RATIO[1]}`, `--hero-m-pos: ${h.image_mobile_focus}% 50%`);
  }
  return vars.join('; ');
}

/** `sizes` for the desktop image. Without a phone image it is also cropped to 4:5 on phones. */
function desktopSizes(size: ImageSize | null, hasMobileImage: boolean): string {
  const wide = size ? `(min-width: ${size.width}px) ${size.width}px, 100vw` : '100vw';
  if (hasMobileImage || !size) return wide;
  // 4:5 frame, image covers it: rendered width = frame height × image ratio = 1.25 × 100vw × w/h.
  const vw = Math.ceil(((MOBILE_RATIO[1] / MOBILE_RATIO[0]) * 100 * size.width) / size.height);
  return `(max-width: 767px) ${vw}vw, ${wide}`;
}

function renderPicture(h: HeroSection): SafeHtml {
  const src = safeUrl(heroImage(h));
  const size = h.image_size ?? null;
  const mobile = h.image_mobile ? safeUrl(h.image_mobile) : null;
  const mobileSize = h.image_mobile_size ?? null;
  const set = srcSet(src, size?.width);
  const dims = size ? html` width="${size.width}" height="${size.height}"` : '';

  const source = mobile
    ? html`<source media="(max-width: 767px)" srcset="${srcSet(mobile, mobileSize?.width) || mobile}" sizes="${
        mobileSize ? `(min-width: ${mobileSize.width}px) ${mobileSize.width}px, 100vw` : '100vw'
      }"${mobileSize ? html` width="${mobileSize.width}" height="${mobileSize.height}"` : ''}>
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
  return html`    <!-- HERO: one image (CMS: Home page → Hero) -->
    <h1 class="ket-sr-only">Kumaran Elite Travels — Tours and Travels</h1>
    <section class="home-hero" id="home" style="${sizeVars(hero, hero.image_size ?? null, hero.image_mobile_size ?? null)}">
      <div class="ket-hero-frame">
        ${renderPicture(hero)}
        ${renderSearch()}
      </div>
      <svg class="ket-hero-curve" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M0 0C480 133.3 960 133.3 1440 0V100H0Z" fill="${CURVE_FILL}"></path>
      </svg>
    </section>
`;
}
