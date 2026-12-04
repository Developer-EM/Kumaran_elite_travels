/**
 * Home hero + announcement bar rules, shared by the public renderer, the admin API (server-side
 * validation) and the admin editor (same limits in the browser). Pure functions: no I/O.
 */
import type { AnnouncementBar, HeroSection } from '@/content/types';

export const MAX_ALT = 200;
/** Phones without a phone image: default horizontal focus of the 4:5 crop (per cent from the left). */
export const DEFAULT_MOBILE_FOCUS = 50;
/** Shown so the site is never empty (also the migration's seed image). */
export const FALLBACK_HERO_IMAGE = '/assets/hero_bg_1.jpg';

const MEDIA_URL = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const urlOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s && MEDIA_URL.test(s) ? s : null;
};
const focusOrDefault = (v: unknown): number => {
  const n = Number(v);
  return v !== null && v !== '' && Number.isInteger(n) && n >= 0 && n <= 100 ? n : DEFAULT_MOBILE_FOCUS;
};

/**
 * Database row → HeroSection. Rows written by the retired slideshow/video editor keep working:
 * without an image, the first slide is used (with its description).
 */
export function normalizeHero(row: Record<string, unknown> | null | undefined): HeroSection {
  const r = row ?? {};
  const firstSlide = Array.isArray(r.slides) ? (r.slides[0] as Record<string, unknown> | undefined) : undefined;
  const image = urlOrNull(r.image) ?? urlOrNull(firstSlide?.image);
  let alt = str(r.image_alt);
  if (!alt && image && image === urlOrNull(firstSlide?.image)) alt = str(firstSlide?.alt);
  return {
    image,
    image_mobile: urlOrNull(r.image_mobile),
    image_alt: alt.slice(0, MAX_ALT),
    image_mobile_focus: focusOrDefault(r.image_mobile_focus),
  };
}

/** The image the page shows: the hero is never empty. */
export function heroImage(h: HeroSection): string {
  return h.image || FALLBACK_HERO_IMAGE;
}

export type HeroErrors = Record<string, string>;

/** Validates the admin editor's JSON on the server (and in the browser before saving). */
export function parseHeroInput(input: unknown): { data: HeroSection; errors: HeroErrors } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: HeroErrors = {};

  const url = (name: string): string | null => {
    const s = str(i[name]);
    if (!s) return null;
    if (s.length > 2000 || !MEDIA_URL.test(s)) {
      errors[name] = 'Use an uploaded file, a path starting with /, or an https:// link.';
      return null;
    }
    return s;
  };
  const alt = str(i.image_alt);
  if (alt.length > MAX_ALT) errors.image_alt = `At most ${MAX_ALT} characters.`;

  const focus = Number(i.image_mobile_focus);
  if (!Number.isInteger(focus) || focus < 0 || focus > 100) errors.image_mobile_focus = 'A whole number from 0 (left) to 100 (right).';

  const data: HeroSection = {
    image: url('image'),
    image_mobile: url('image_mobile'),
    image_alt: alt.slice(0, MAX_ALT),
    image_mobile_focus: errors.image_mobile_focus ? DEFAULT_MOBILE_FOCUS : focus,
  };
  if (!data.image && !errors.image) errors.image = 'Upload or choose an image.';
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
