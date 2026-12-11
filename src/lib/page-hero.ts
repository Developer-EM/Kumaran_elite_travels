/**
 * Page heroes: the banner image (or slideshow) at the top of the 7 main pages, edited in the admin
 * ("Page hero" card on each module) and stored in the page_hero table, one row per page.
 * Shared by the public renderers, the admin API (server-side validation) and the admin editor (the
 * same limits in the browser). Pure functions: no I/O. The single/slideshow rules are the About
 * banner's (about-banner.ts), which this generalises.
 */
import type { AboutBanner } from '@/content/types';
import { DEFAULT_INTERVAL, parseAboutBannerInput, normalizeBannerFields, type BannerErrors } from './about-banner';

export const PAGE_HERO_KEYS = ['about', 'services', 'packages', 'destinations', 'gallery', 'vehicles', 'contact'] as const;
export type PageHeroKey = (typeof PAGE_HERO_KEYS)[number];
export const isPageHeroKey = (v: unknown): v is PageHeroKey => typeof v === 'string' && (PAGE_HERO_KEYS as readonly string[]).includes(v);

/** A page's hero: the About banner's fields, plus whether the banner image is shown at all. */
export interface PageHero extends AboutBanner {
  enabled: boolean;
}

export interface PageHeroPage {
  key: PageHeroKey;
  /** Admin module where its card is shown, and the public page. */
  adminPath: string;
  publicPath: string;
  label: string;
  /** The image the page uses today: the seed, and the fallback when a stored image is missing or fails to load. */
  image: string;
  alt: string;
  /** Pages without a banner image today (Contact, Gallery) start switched off, so they look the same. */
  enabled: boolean;
}

export const PAGE_HERO_PAGES: Record<PageHeroKey, PageHeroPage> = {
  about: { key: 'about', adminPath: '/admin/about', publicPath: '/about', label: 'About page', image: '/assets/about_hero.jpg', alt: '', enabled: true },
  services: { key: 'services', adminPath: '/admin/services', publicPath: '/services', label: 'Services page', image: '/assets/hero_vehicle.jpg', alt: 'Kumaran Elite Travels Chauffeur Driven Taxi', enabled: true },
  packages: { key: 'packages', adminPath: '/admin/packages', publicPath: '/packages', label: 'Packages page', image: '/assets/ooty.jpg', alt: 'Ooty Hill Station Tour Package', enabled: true },
  destinations: { key: 'destinations', adminPath: '/admin/destinations', publicPath: '/destinations', label: 'Destinations page', image: '/assets/munnar.jpg', alt: 'Munnar Hill Station Tea Valleys', enabled: true },
  gallery: { key: 'gallery', adminPath: '/admin/gallery', publicPath: '/gallery', label: 'Gallery page', image: '/assets/about_hero.jpg', alt: '', enabled: false },
  vehicles: { key: 'vehicles', adminPath: '/admin/vehicles', publicPath: '/vehicles', label: 'Vehicles page', image: '/assets/hero_vehicle.jpg', alt: 'Kumaran Elite Travels Premium Taxi Fleet', enabled: true },
  contact: { key: 'contact', adminPath: '/admin/contact', publicPath: '/contact', label: 'Contact page', image: '/assets/about_hero.jpg', alt: '', enabled: false },
};

/** Cache tag of one page's hero: a save refreshes that page only. */
export const pageHeroTag = (key: PageHeroKey) => `page-hero:${key}`;

/** The hero a page has before anything is saved: the image it uses today. */
export function defaultPageHero(key: PageHeroKey): PageHero {
  const p = PAGE_HERO_PAGES[key];
  return { enabled: p.enabled, mode: 'single', image: p.image, image_mobile: null, image_alt: p.alt, slides: [], interval: DEFAULT_INTERVAL };
}

/** A stored row (or nothing) → PageHero. A missing row or broken values fall back to the page's current image. */
export function normalizePageHero(key: PageHeroKey, row: Record<string, unknown> | null | undefined): PageHero {
  if (!row) return defaultPageHero(key);
  const p = PAGE_HERO_PAGES[key];
  const banner = normalizeBannerFields(row, p.image, p.alt);
  return { ...banner, enabled: typeof row.enabled === 'boolean' ? row.enabled : p.enabled };
}

/**
 * Validates the admin editor's JSON on the server (and in the browser before saving). With the
 * image switched off, an image is not required (Contact and Gallery have none until one is chosen).
 */
export function parsePageHeroInput(input: unknown): { data: PageHero; errors: BannerErrors } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: BannerErrors = {};
  if (typeof i.enabled !== 'boolean') errors.enabled = 'Choose whether the banner image is shown.';
  const enabled = i.enabled !== false;
  const { data, errors: bannerErrors } = parseAboutBannerInput(i, { requireImage: enabled });
  return { data: { ...data, enabled }, errors: { ...errors, ...bannerErrors } };
}

/** PageHero → page_hero row (column names). */
export function pageHeroRow(key: PageHeroKey, h: PageHero) {
  return {
    page_key: key,
    enabled: h.enabled,
    mode: h.mode,
    image: h.image || null,
    image_mobile: h.image_mobile,
    image_alt: h.image_alt,
    slides: h.slides.map((s) => ({ image: s.image, alt: s.alt })),
    interval_seconds: h.interval,
  };
}

/** page_hero row → the shape normalizePageHero reads. */
export function fromPageHeroRow(row: Record<string, unknown>): Record<string, unknown> {
  return { ...row, interval: row.interval_seconds };
}
