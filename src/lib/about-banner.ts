/**
 * About page banner rules, shared by the public renderer, the admin API (server-side validation)
 * and the admin editor (same limits in the browser). Pure functions: no I/O.
 */
import type { AboutBanner, AboutBannerSlide, AboutPageContent } from '@/content/types';
import { MAX_ALT } from './hero';

export const MIN_SLIDES = 2;
export const MAX_SLIDES = 6;
export const DEFAULT_INTERVAL = 5;
export const MIN_INTERVAL = 3;
export const MAX_INTERVAL = 10;
/** The banner is never empty: the About page's existing hero image. */
export const FALLBACK_ABOUT_BANNER_IMAGE = '/assets/about_hero.jpg';

const MEDIA_URL = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const urlOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s && s.length <= 2000 && MEDIA_URL.test(s) ? s : null;
};

/**
 * Stored document → AboutBanner. Documents saved before the banner existed (or with broken
 * values) get the About page's existing hero image, so the page always has a banner.
 */
export function normalizeAboutBanner(about: Pick<AboutPageContent, 'banner' | 'hero'>): AboutBanner {
  const heroImage = urlOrNull(about.hero?.image);
  return normalizeBannerFields(
    (about.banner ?? {}) as unknown as Record<string, unknown>,
    heroImage ?? FALLBACK_ABOUT_BANNER_IMAGE,
    heroImage ? str(about.hero?.image_alt) : '',
  );
}

/**
 * Stored banner fields → AboutBanner (also used for the other pages' heroes, page-hero.ts). A missing
 * or unusable image falls back to `fallbackImage`, whose alt text is `fallbackAlt`.
 */
export function normalizeBannerFields(b: Record<string, unknown>, fallbackImage: string, fallbackAlt: string): AboutBanner {
  const image = urlOrNull(b.image) ?? fallbackImage;
  const image_alt = (typeof b.image_alt === 'string' ? str(b.image_alt) : image === fallbackImage ? fallbackAlt : '').slice(0, MAX_ALT);
  const slides: AboutBannerSlide[] = (Array.isArray(b.slides) ? b.slides : [])
    .map((s) => s as Record<string, unknown>)
    .map((s) => ({ image: urlOrNull(s?.image) ?? '', alt: str(s?.alt).slice(0, MAX_ALT) }))
    .filter((s) => s.image)
    .slice(0, MAX_SLIDES);
  const n = Number(b.interval);
  const interval = Number.isInteger(n) && n >= MIN_INTERVAL && n <= MAX_INTERVAL ? n : DEFAULT_INTERVAL;
  // A slideshow needs at least two slides; otherwise the single image is shown.
  const mode = b.mode === 'slideshow' && slides.length >= MIN_SLIDES ? 'slideshow' : 'single';
  return { mode, image, image_mobile: urlOrNull(b.image_mobile), image_alt, slides, interval };
}

export type BannerErrors = Record<string, string>;

/**
 * Validates the admin editor's JSON on the server (and in the browser before saving).
 * requireImage: false when the banner image is switched off (page heroes), so none is needed.
 */
export function parseAboutBannerInput(input: unknown, { requireImage = true }: { requireImage?: boolean } = {}): { data: AboutBanner; errors: BannerErrors } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: BannerErrors = {};
  const badUrl = 'Use an uploaded file, a path starting with /, or an https:// link.';

  const mode = i.mode === 'slideshow' ? 'slideshow' : i.mode === 'single' ? 'single' : null;
  if (!mode) errors.mode = 'Choose "Single image" or "Slideshow".';

  const url = (v: unknown, key: string, required: boolean): string | null => {
    const s = str(v);
    if (!s) {
      if (required) errors[key] = 'Upload or choose an image.';
      return null;
    }
    if (!urlOrNull(s)) {
      errors[key] = badUrl;
      return null;
    }
    return s;
  };
  const alt = (v: unknown, key: string): string => {
    const s = str(v);
    if (s.length > MAX_ALT) errors[key] = `At most ${MAX_ALT} characters.`;
    return s.slice(0, MAX_ALT);
  };

  const rawSlides = Array.isArray(i.slides) ? i.slides : [];
  if (rawSlides.length > MAX_SLIDES) errors.slides = `At most ${MAX_SLIDES} slides.`;
  const slides = rawSlides.slice(0, MAX_SLIDES).map((s, n) => {
    const r = (s ?? {}) as Record<string, unknown>;
    return { image: url(r.image, `slides.${n}.image`, requireImage && mode === 'slideshow') ?? '', alt: alt(r.alt, `slides.${n}.alt`) };
  });
  if (requireImage && mode === 'slideshow' && slides.length < MIN_SLIDES) errors.slides = `A slideshow needs at least ${MIN_SLIDES} slides.`;

  const n = Number(i.interval);
  const intervalOk = Number.isInteger(n) && n >= MIN_INTERVAL && n <= MAX_INTERVAL;
  if (!intervalOk) errors.interval = `A whole number of seconds from ${MIN_INTERVAL} to ${MAX_INTERVAL}.`;

  const data: AboutBanner = {
    mode: mode ?? 'single',
    image: url(i.image, 'image', requireImage && mode !== 'slideshow') ?? '',
    image_mobile: url(i.image_mobile, 'image_mobile', false),
    image_alt: alt(i.image_alt, 'image_alt'),
    // Slides without an image are dropped in single-image mode (they are not shown anyway).
    slides: slides.filter((s) => s.image),
    interval: intervalOk ? n : DEFAULT_INTERVAL,
  };
  return { data, errors };
}
