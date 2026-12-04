/**
 * Home hero + announcement bar rules, shared by the public renderer, the admin API (server-side
 * validation) and the admin editor (same limits in the browser). Pure functions: no I/O.
 */
import type { AnnouncementBar, HeroMediaType, HeroSection, HeroSlide } from '@/content/types';

export const HERO_MEDIA_TYPES: HeroMediaType[] = ['image', 'video', 'slideshow'];
export const MIN_SLIDES = 2;
export const MAX_SLIDES = 8;
export const MIN_INTERVAL = 2;
export const MAX_INTERVAL = 30;
export const DEFAULT_INTERVAL = 5;
export const MAX_ALT = 200;
/** Shown so the site is never empty (also the migration's seed image). */
export const FALLBACK_HERO_IMAGE = '/assets/hero_bg_1.jpg';

const MEDIA_URL = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
const VIDEO_URL = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const urlOrNull = (v: unknown, re = MEDIA_URL): string | null => {
  const s = str(v);
  return s && re.test(s) ? s : null;
};

function cleanSlides(v: unknown): HeroSlide[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((s) => ({ image: urlOrNull((s as HeroSlide)?.image) ?? '', alt: str((s as HeroSlide)?.alt).slice(0, MAX_ALT) }))
    .filter((s) => s.image)
    .slice(0, MAX_SLIDES);
}

/**
 * Database row → HeroSection. Tolerates rows written before the media migration (no media_type,
 * `background_video_url`), and falls back to something that renders if a mode is incomplete.
 */
export function normalizeHero(row: Record<string, unknown> | null | undefined): HeroSection {
  const r = row ?? {};
  const slides = cleanSlides(r.slides);
  const interval = Number(r.slide_interval);
  const hero: HeroSection = {
    media_type: HERO_MEDIA_TYPES.includes(r.media_type as HeroMediaType) ? (r.media_type as HeroMediaType) : 'slideshow',
    image: urlOrNull(r.image),
    image_mobile: urlOrNull(r.image_mobile),
    image_alt: str(r.image_alt).slice(0, MAX_ALT),
    video_url: urlOrNull(r.video_url ?? r.background_video_url, VIDEO_URL),
    poster: urlOrNull(r.poster),
    slides,
    slide_interval: Number.isInteger(interval) && interval >= MIN_INTERVAL && interval <= MAX_INTERVAL ? interval : DEFAULT_INTERVAL,
  };
  return hero;
}

/** What the page actually renders: an incomplete mode degrades to an image that exists. */
export function effectiveHero(h: HeroSection): HeroSection {
  if (h.media_type === 'video' && h.video_url) return h;
  if (h.media_type === 'slideshow' && h.slides.length >= MIN_SLIDES) return h;
  const image = (h.media_type === 'image' && h.image) || h.image || h.slides[0]?.image || h.poster || FALLBACK_HERO_IMAGE;
  const alt = h.media_type === 'image' ? h.image_alt : h.image === image ? h.image_alt : (h.slides.find((s) => s.image === image)?.alt ?? '');
  return { ...h, media_type: 'image', image, image_alt: alt };
}

export type HeroErrors = Record<string, string>;

/** Validates the admin editor's JSON on the server. Keeps every mode's data, checks the chosen one. */
export function parseHeroInput(input: unknown): { data: HeroSection; errors: HeroErrors } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: HeroErrors = {};
  const mediaType = i.media_type as HeroMediaType;
  if (!HERO_MEDIA_TYPES.includes(mediaType)) errors.media_type = 'Choose Image, Video or Slideshow.';

  const url = (name: string, re = MEDIA_URL): string | null => {
    const s = str(i[name]);
    if (!s) return null;
    if (s.length > 2000 || !re.test(s)) {
      errors[name] = 'Use an uploaded file, a path starting with /, or an https:// link.';
      return null;
    }
    return s;
  };
  const alt = (name: string): string => {
    const s = str(i[name]);
    if (s.length > MAX_ALT) errors[name] = `At most ${MAX_ALT} characters.`;
    return s.slice(0, MAX_ALT);
  };

  const rawSlides = Array.isArray(i.slides) ? i.slides : [];
  if (rawSlides.length > MAX_SLIDES) errors.slides = `At most ${MAX_SLIDES} slides.`;
  const slides: HeroSlide[] = [];
  rawSlides.slice(0, MAX_SLIDES).forEach((s, n) => {
    const image = str((s as HeroSlide)?.image);
    const a = str((s as HeroSlide)?.alt);
    if (!image || image.length > 2000 || !MEDIA_URL.test(image)) errors[`slides.${n}.image`] = `Slide ${n + 1}: the image is missing or not a valid link.`;
    if (a.length > MAX_ALT) errors[`slides.${n}.alt`] = `Slide ${n + 1}: description is too long (max ${MAX_ALT}).`;
    slides.push({ image, alt: a.slice(0, MAX_ALT) });
  });

  const interval = Number(i.slide_interval);
  if (!Number.isInteger(interval) || interval < MIN_INTERVAL || interval > MAX_INTERVAL)
    errors.slide_interval = `Whole seconds from ${MIN_INTERVAL} to ${MAX_INTERVAL}.`;

  const data: HeroSection = {
    media_type: HERO_MEDIA_TYPES.includes(mediaType) ? mediaType : 'image',
    image: url('image'),
    image_mobile: url('image_mobile'),
    image_alt: alt('image_alt'),
    video_url: url('video_url', VIDEO_URL),
    poster: url('poster'),
    slides,
    slide_interval: Number.isInteger(interval) ? interval : DEFAULT_INTERVAL,
  };

  if (mediaType === 'image' && !data.image && !errors.image) errors.image = 'Upload or choose an image.';
  if (mediaType === 'video' && !data.video_url && !errors.video_url) errors.video_url = 'Upload a video or paste its link.';
  if (mediaType === 'slideshow' && slides.length < MIN_SLIDES) errors.slides = `A slideshow needs ${MIN_SLIDES} to ${MAX_SLIDES} images.`;
  return { data, errors };
}

// ---------------------------------------------------------------------------------------------
// Announcement bar
// ---------------------------------------------------------------------------------------------
export const DEFAULT_ANNOUNCEMENT_BG = '#111113';
export const DEFAULT_ANNOUNCEMENT_FG = '#ffffff';

export function normalizeAnnouncement(row: Record<string, unknown> | null | undefined): AnnouncementBar | null {
  if (!row) return null;
  return {
    is_active: row.is_active === true,
    text: str(row.text),
    link_url: str(row.link_url) || null,
    link_text: str(row.link_text) || null,
    link_new_tab: row.link_new_tab === true,
    bg_color: HEX_COLOR.test(str(row.bg_color)) ? str(row.bg_color) : DEFAULT_ANNOUNCEMENT_BG,
    text_color: HEX_COLOR.test(str(row.text_color)) ? str(row.text_color) : DEFAULT_ANNOUNCEMENT_FG,
    starts_at: str(row.starts_at) || null,
    ends_at: str(row.ends_at) || null,
  };
}

/** Switched on, has text, and inside its optional start/end window. */
export function isAnnouncementLive(a: AnnouncementBar | null, now = new Date()): a is AnnouncementBar {
  if (!a || !a.is_active || !a.text.trim()) return false;
  if (a.starts_at && new Date(a.starts_at) > now) return false;
  if (a.ends_at && new Date(a.ends_at) < now) return false;
  return true;
}

/** WCAG contrast ratio of two #rrggbb colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  if (!HEX_COLOR.test(a) || !HEX_COLOR.test(b)) return 1;
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
