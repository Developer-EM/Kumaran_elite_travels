/**
 * Page heroes on the public pages (admin: "Page hero" card on each module; src/lib/page-hero.ts).
 * One banner component for all of them: the About banner's media (one image with an optional phone
 * image, or a crossfading slideshow driven by public/js/pages.js), placed inside each page's own
 * banner markup and CSS. While a page still has its original image, its original markup is kept.
 */
import type { ImageSize, SiteContent } from '@/content/types';
import { defaultPageHero, PAGE_HERO_PAGES, type PageHero, type PageHeroKey } from '@/lib/page-hero';
import { normalizeAboutBanner } from '@/lib/about-banner';
import { fallbackUrl, srcSet } from '@/lib/images';
import { html, safeUrl, type SafeHtml } from './html';
import { avifSource } from './hero-image';

/** The hero a page shows: the stored one, else what the page shows today (About: its banner). */
export function resolvePageHero(key: PageHeroKey, c: SiteContent): PageHero {
  const stored = c.pageHeroes?.[key];
  if (stored) return stored;
  if (key === 'about') return { ...(c.about.banner ?? normalizeAboutBanner(c.about)), enabled: true };
  return defaultPageHero(key);
}

/** Whether the page shows a banner image at all. */
export function pageHeroShown(key: PageHeroKey, c: SiteContent): boolean {
  const h = resolvePageHero(key, c);
  return h.enabled && Boolean(h.mode === 'slideshow' ? h.slides.length : h.image);
}

/** True while the hero is exactly the page's original image (the original markup is then kept). */
export function isOriginalHero(key: PageHeroKey, h: PageHero): boolean {
  const p = PAGE_HERO_PAGES[key];
  return h.enabled && h.mode === 'single' && h.image === p.image && !h.image_mobile && h.image_alt === p.alt;
}

const dims = (size: ImageSize | null | undefined): SafeHtml | '' => (size ? html` width="${size.width}" height="${size.height}"` : '');

/**
 * One banner image. The first is loaded at once with high priority; later slides carry their URLs in
 * data-* attributes and pages.js loads them after the page. data-fallback: shown instead if the file
 * cannot be loaded (pages.js), so the banner is never blank or broken.
 */
export function bannerImage(o: {
  src: string;
  alt: string;
  size?: ImageSize | null;
  mobile?: string | null;
  mobileSize?: ImageSize | null;
  first: boolean;
  className: string;
  sizes?: string;
  fallback?: string;
}): SafeHtml {
  const src = safeUrl(o.src);
  const sizes = o.sizes ?? '100vw';
  const set = srcSet(src, o.size?.width);
  const first = fallbackUrl(src, o.size?.width);
  const mobile = o.mobile ? safeUrl(o.mobile) : null;
  const source = mobile
    ? html`<source media="(max-width: 767px)" srcset="${srcSet(mobile, o.mobileSize?.width) || mobile}" sizes="100vw"${dims(o.mobileSize)}>`
    : '';
  const fb = o.fallback && o.fallback !== o.src ? html` data-fallback="${safeUrl(o.fallback)}"` : '';
  const img = o.first
    ? html`<img class="${o.className}" src="${first}"${set ? html` srcset="${set}" sizes="${sizes}"` : ''} alt="${o.alt}"${dims(o.size)}${fb} fetchpriority="high" loading="eager">`
    : html`<img class="${o.className}" data-src="${first}"${set ? html` data-srcset="${set}" sizes="${sizes}"` : ''} alt="${o.alt}"${dims(o.size)}${fb} decoding="async">`;
  return html`<picture>${source}${o.first ? avifSource(src, o.size?.width, sizes) : ''}${img}</picture>`;
}

/**
 * The banner media: one image, or the slideshow (2–6 slides, dots, crossfade; pages.js pauses it on
 * hover and shows the first slide only to visitors who prefer reduced motion).
 * `id` is what pages.js looks for; `extraClass` places it in the page's banner.
 */
export function bannerMedia(b: PageHero, o: { id: string; extraClass?: string; imgClass?: string; sizes?: string; fallback?: string }): SafeHtml {
  const cls = `about-banner-media${o.extraClass ? ` ${o.extraClass}` : ''}`;
  const imgClass = o.imgClass ?? 'about-banner-img';
  if (b.mode !== 'slideshow') {
    return html`<div class="${cls}">
        <div class="about-banner-slide is-active">${bannerImage({
          src: b.image,
          alt: b.image_alt,
          size: b.image_size,
          mobile: b.image_mobile,
          mobileSize: b.image_mobile_size,
          first: true,
          className: imgClass,
          sizes: o.sizes,
          fallback: o.fallback,
        })}</div>
      </div>`;
  }
  const n = b.slides.length;
  return html`<div class="${cls}" id="${o.id}" data-banner-slides data-interval="${b.interval}">
${b.slides.map(
  (s, i) => html`        <div class="about-banner-slide${i === 0 ? ' is-active' : ''}"${i === 0 ? '' : html` aria-hidden="true"`}>${bannerImage({
    src: s.image,
    alt: s.alt,
    size: s.size,
    first: i === 0,
    className: imgClass,
    sizes: o.sizes,
    fallback: o.fallback,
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

/**
 * The full-width banner image of Services, Packages and Destinations (inside .kb-banner). `original`
 * renders the page's original image exactly as before. Switched off: no image (the banner keeps its
 * text on its dark background).
 */
export function kbBannerMedia(key: PageHeroKey, c: SiteContent, original: () => SafeHtml): SafeHtml | '' {
  if (!pageHeroShown(key, c)) return '';
  const h = resolvePageHero(key, c);
  if (isOriginalHero(key, h)) return original();
  return bannerMedia(h, { id: `${key}BannerSlides`, extraClass: 'kb-banner-media', fallback: PAGE_HERO_PAGES[key].image });
}

/**
 * Contact and Gallery have no banner today. Switched on, they get the About page's compact banner
 * (image only) at the top; switched off (the default), nothing.
 */
export function compactBanner(key: PageHeroKey, c: SiteContent): SafeHtml | '' {
  if (!pageHeroShown(key, c)) return '';
  const h = resolvePageHero(key, c);
  return html`    <!-- PAGE HERO (admin: ${PAGE_HERO_PAGES[key].label} → Page hero) -->
    <section class="about-banner page-hero-banner" aria-label="${h.mode === 'single' ? h.image_alt || 'Banner' : 'Banner'}">
      ${bannerMedia(h, { id: `${key}BannerSlides`, fallback: PAGE_HERO_PAGES[key].image })}
    </section>
`;
}

/**
 * The Vehicles page's framed image beside the title (shown from 768 px). `original` renders the
 * original image exactly as before. Switched off: nothing (the title then uses the full width).
 */
export function vehiclesHeroMedia(c: SiteContent, original: () => SafeHtml): SafeHtml | '' {
  if (!pageHeroShown('vehicles', c)) return '';
  const h = resolvePageHero('vehicles', c);
  const media = isOriginalHero('vehicles', h)
    ? original()
    : html`<div class="veh-hero-frame">
              ${bannerMedia(h, { id: 'vehiclesBannerSlides', sizes: '(min-width: 1024px) 400px, 280px', fallback: PAGE_HERO_PAGES.vehicles.image })}
            </div>`;
  return html`          <div class="veh-hero-media">
            ${media}
          </div>`;
}
