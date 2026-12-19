/**
 * Page heroes on the public pages (admin: "Page hero" card on each module; src/lib/page-hero.ts).
 * One banner component for all of them: the About banner's media (one image with an optional phone
 * image, or a crossfading slideshow driven by public/js/pages.js), placed inside each page's own
 * banner markup and CSS. While a page still has its original image, its original markup is kept.
 * The hero texts (eyebrow, heading and highlight, description, buttons, trust row) come from the
 * same record, over each page's current text (resolveHeroText).
 */
import type { ImageSize, SiteContent } from '@/content/types';
import { defaultPageHero, PAGE_HERO_PAGES, type PageHero, type PageHeroKey } from '@/lib/page-hero';
import { normalizeAboutBanner } from '@/lib/about-banner';
import { findHighlight, mergeHeroText, splitStarTitle, type PageHeroText } from '@/lib/page-hero-text';
import { fallbackUrl, srcSet } from '@/lib/images';
import { html, safeUrl, type SafeHtml } from './html';
import { avifSource } from './hero-image';

/** The hero a page shows: the stored one, else what the page shows today (About: its banner). */
export function resolvePageHero(key: PageHeroKey, c: SiteContent): PageHero {
  const stored = c.pageHeroes?.[key];
  if (stored) return stored;
  if (key === 'about') return { ...(c.about.banner ?? normalizeAboutBanner(c.about)), enabled: true, text: {} };
  return defaultPageHero(key);
}

type HeroDocs = { about?: SiteContent['about'] | null; contactPage?: SiteContent['contactPage'] | null };

/**
 * The page's current hero text, before anything is saved in its Page hero card: the code default,
 * or for About and Contact the texts of their page documents (where they were edited until now).
 */
export function defaultHeroText(key: PageHeroKey, docs: HeroDocs): PageHeroText {
  const base = PAGE_HERO_PAGES[key].text;
  const hero = key === 'about' ? docs.about?.hero : key === 'contact' ? docs.contactPage?.hero : undefined;
  if (!hero) return base;
  const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
  const title = typeof hero.title === 'string' && hero.title.trim() ? splitStarTitle(hero.title.trim()) : { heading: base.heading, highlight: base.highlight };
  const out: PageHeroText = { ...base, ...title, eyebrow: text(hero.eyebrow, base.eyebrow), description: text(hero.description, base.description) };
  if (key === 'about' && docs.about) {
    const a = docs.about.hero;
    if (Array.isArray(a.actions)) {
      out.buttons = a.actions
        .slice(0, 2)
        .filter(Boolean)
        .map((b) => ({ label: b.label, href: b.href ?? '', show: true, ...(b.icon ? { icon: b.icon } : {}) }));
    }
    if (Array.isArray(a.meta)) {
      out.trust = a.meta.slice(0, 5).map((m) => ({ text: m.text, icon: m.icon }));
      out.trust_enabled = a.meta.length > 0;
    }
  }
  return out;
}

/** The hero text a page shows: what was saved in its Page hero card, over its current text. */
export function resolveHeroText(key: PageHeroKey, c: SiteContent): PageHeroText {
  return mergeHeroText(defaultHeroText(key, c), resolvePageHero(key, c).text ?? {});
}

/** The heading, with the highlighted words in the accent colour (none when they are not in it). Plain text, escaped. */
export function heroTitle(t: Pick<PageHeroText, 'heading' | 'highlight'>, accentClass = 'gold-accent'): SafeHtml {
  const at = findHighlight(t.heading, t.highlight);
  if (!at) return html`${t.heading}`;
  return html`${t.heading.slice(0, at.start)}<span class="${accentClass}">${t.heading.slice(at.start, at.end)}</span>${t.heading.slice(at.end)}`;
}

/** The hero's shown buttons, as the site's button links (icon after the label). */
export function heroButtons(t: PageHeroText): { label: string; href: string; icon?: string }[] {
  return t.buttons.filter((b) => b.show && b.label && b.href).map((b) => ({ label: b.label, href: b.href, ...(b.icon ? { icon: b.icon } : {}) }));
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

/** A banner whose file size could not be read: only the attributes' shape, the CSS fills and crops (object-fit: cover). */
const BANNER_BOX: ImageSize = { width: 1920, height: 1080 };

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
    ? html`<img class="${o.className}" src="${first}"${set ? html` srcset="${set}" sizes="${sizes}"` : ''} alt="${o.alt}"${dims(o.size ?? BANNER_BOX)}${fb} fetchpriority="high" loading="eager">`
    : html`<img class="${o.className}" data-src="${first}"${set ? html` data-srcset="${set}" sizes="${sizes}"` : ''} alt="${o.alt}"${dims(o.size ?? BANNER_BOX)}${fb} decoding="async">`;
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
 * The About page's banner, shared with the Vehicles page: a full-width image (or slideshow) under a
 * dark gradient, with the eyebrow and heading on the left and an optional paragraph below them. Same
 * height rules on both pages (--about-hero-* in pages.css). Switched off: the text on the dark
 * background. `extraClass` adjusts it for one page (Vehicles: a darker shade for its paragraph, slide
 * dots clear of its tabs); `tag` is its element (Vehicles: a div inside its hero section).
 */
export function aboutStyleBanner(
  key: PageHeroKey,
  c: SiteContent,
  o: { fallback: string; tag?: 'section' | 'div'; extraClass?: string; leadClass?: string },
): SafeHtml {
  const t = resolveHeroText(key, c);
  const media = pageHeroShown(key, c) ? bannerMedia(resolvePageHero(key, c), { id: `${key}BannerSlides`, fallback: o.fallback }) : '';
  const lead = o.leadClass && t.description ? html`
          <p class="${o.leadClass}">${t.description}</p>` : '';
  const body = html`
      ${media}
      <div class="about-banner-shade" aria-hidden="true"></div>
      <div class="inner-container about-banner-inner">
        <div class="about-banner-copy">
          <div class="section-eyebrow eyebrow-gold">
            <span class="eyebrow-line"></span>
            <span class="eyebrow-text">${t.eyebrow}</span>
          </div>
          <h1 class="about-banner-title">${heroTitle(t)}</h1>${lead}
        </div>
      </div>
    `;
  const cls = `about-banner${o.extraClass ? ` ${o.extraClass}` : ''}`;
  return o.tag === 'div' ? html`<div class="${cls}">${body}</div>` : html`<section class="${cls}">${body}</section>`;
}
