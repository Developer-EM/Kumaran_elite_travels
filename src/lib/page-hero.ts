/**
 * Page heroes: the banner image (or slideshow) at the top of the 7 main pages and the Booking page, edited in the admin
 * ("Page hero" card on each module) and stored in the page_hero table, one row per page.
 * Shared by the public renderers, the admin API (server-side validation) and the admin editor (the
 * same limits in the browser). Pure functions: no I/O. The single/slideshow rules are the About
 * banner's (about-banner.ts), which this generalises.
 */
import type { AboutBanner } from '@/content/types';
import { DEFAULT_INTERVAL, parseAboutBannerInput, normalizeBannerFields, type BannerErrors } from './about-banner';
import { heroTextColumns, normalizeStoredText, parseHeroTextInput, type HeroTextParts, type PageHeroText, type StoredHeroText } from './page-hero-text';

export const PAGE_HERO_KEYS = ['about', 'services', 'packages', 'destinations', 'gallery', 'vehicles', 'contact', 'booking'] as const;
export type PageHeroKey = (typeof PAGE_HERO_KEYS)[number];
export const isPageHeroKey = (v: unknown): v is PageHeroKey => typeof v === 'string' && (PAGE_HERO_KEYS as readonly string[]).includes(v);

/**
 * A page's hero: the About banner's fields, whether the banner image is shown at all, and the texts
 * that were saved (the rest is the page's current text: resolveHeroText in views/page-hero.ts).
 */
export interface PageHero extends AboutBanner {
  enabled: boolean;
  text: StoredHeroText;
}

/** What the admin editor sends: the banner fields plus every text field. */
export interface PageHeroInput extends Omit<PageHero, 'text'>, PageHeroText {}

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
  /** The hero's current texts (About and Contact: their page documents' texts come first). */
  text: PageHeroText;
  /** The optional parts its hero has: buttons (Gallery 1, About 2) and the trust row (About). */
  parts: HeroTextParts;
}

const noButtons = { buttons: [], trust_enabled: false, trust: [] };
const plain: HeroTextParts = { buttons: 0, trust: false };

/**
 * The Vehicles banner's default photo (the seed, and the fallback when an image fails). The old
 * framed car photo (/assets/hero_vehicle.jpg) is a cut-out on white that does not work full width.
 */
export const VEHICLES_DEFAULT_IMAGE = '/assets/sedan.jpg';
/** The Vehicles banner's image before this change (a stored row still on it moves to the new default). */
export const VEHICLES_OLD_IMAGE = '/assets/hero_vehicle.jpg';

export const PAGE_HERO_PAGES: Record<PageHeroKey, PageHeroPage> = {
  about: {
    key: 'about',
    adminPath: '/admin/about',
    publicPath: '/about',
    label: 'About page',
    image: '/assets/about_hero.jpg',
    alt: '',
    enabled: true,
    text: {
      eyebrow: 'SINCE 2012 • TIRUCHIRAPPALLI',
      heading: "Trichy's Trusted Partner for South India Journeys",
      highlight: 'South India',
      description:
        'Headquartered in Tiruchirappalli, Kumaran Elite Travels delivers dependable taxi services, airport transfers, outstation trips, and thoughtfully planned tour packages for families, groups, pilgrims, and corporate travellers.',
      buttons: [
        { label: 'Explore Services', href: '/services', show: true, icon: 'fas fa-arrow-right' },
        { label: 'Contact Our Team', href: '/contact', show: true },
      ],
      trust_enabled: true,
      trust: [
        { icon: 'fas fa-shield-alt', text: 'Safe & Reliable' },
        { icon: 'fas fa-tag', text: 'Transparent Pricing' },
        { icon: 'fas fa-clock', text: '24/7 Available' },
      ],
    },
    parts: { buttons: 2, trust: true },
  },
  services: {
    key: 'services',
    adminPath: '/admin/services',
    publicPath: '/services',
    label: 'Services page',
    image: '/assets/hero_vehicle.jpg',
    alt: 'Kumaran Elite Travels Chauffeur Driven Taxi',
    enabled: true,
    text: {
      eyebrow: 'WHAT WE OFFER',
      heading: 'Complete Travel & Taxi Services in Trichy',
      highlight: 'Taxi Services',
      description:
        'From punctual Trichy International Airport transfers and fixed-rate one-way drops to customized South India tour packages, hotel assistance, corporate transport, and group vehicle rentals.',
      ...noButtons,
    },
    parts: plain,
  },
  packages: {
    key: 'packages',
    adminPath: '/admin/packages',
    publicPath: '/packages',
    label: 'Packages page',
    image: '/assets/ooty.jpg',
    alt: 'Ooty Hill Station Tour Package',
    enabled: true,
    text: {
      eyebrow: 'CURATED ITINERARIES',
      heading: 'South India Tour Packages',
      highlight: 'Tour Packages',
      description:
        'Discover curated travel packages from Trichy to misty hill stations, sacred temple towns, coastal landmarks, and Tamil Nadu heritage circuits — tailored to your dates and group size.',
      ...noButtons,
    },
    parts: plain,
  },
  destinations: {
    key: 'destinations',
    adminPath: '/admin/destinations',
    publicPath: '/destinations',
    label: 'Destinations page',
    image: '/assets/munnar.jpg',
    alt: 'Munnar Hill Station Tea Valleys',
    enabled: true,
    text: {
      eyebrow: 'EXPLORE SOUTH INDIA',
      heading: 'Scenic Hills, Sacred Cities & Coastal Gateways',
      highlight: 'Coastal',
      description:
        'Travel comfortably from Trichy across more than 120 South Indian cities — from misty tea sanctuaries in the Western Ghats to timeless temple corridors and ocean horizons.',
      ...noButtons,
    },
    parts: plain,
  },
  gallery: {
    key: 'gallery',
    adminPath: '/admin/gallery',
    publicPath: '/gallery',
    label: 'Gallery page',
    image: '/assets/about_hero.jpg',
    alt: '',
    enabled: false,
    text: {
      eyebrow: 'OUR GALLERY',
      heading: 'Moments From Our Journeys',
      highlight: '',
      description: 'Hill stations, temple towns and coastal getaways across South India, travelled with our guests from Trichy.',
      buttons: [{ label: 'View Tour Packages', href: '/packages', show: true, icon: 'fas fa-arrow-right' }],
      trust_enabled: false,
      trust: [],
    },
    parts: { buttons: 1, trust: false },
  },
  vehicles: {
    key: 'vehicles',
    adminPath: '/admin/vehicles',
    publicPath: '/vehicles',
    label: 'Vehicles page',
    image: VEHICLES_DEFAULT_IMAGE,
    alt: 'Kumaran Elite Travels Premium Taxi Fleet',
    enabled: true,
    text: {
      eyebrow: 'OUR FLEET',
      heading: 'Well-Maintained Vehicles for Every Trip',
      highlight: 'Vehicles',
      description:
        'Choose from clean, air-conditioned hatchbacks, sedans, spacious SUVs, Toyota Innova Hycross MPVs, and 12–14 seater Tempo Travellers driven by experienced Tamil Nadu chauffeurs.',
      ...noButtons,
    },
    parts: plain,
  },
  contact: {
    key: 'contact',
    adminPath: '/admin/contact',
    publicPath: '/contact',
    label: 'Contact page',
    image: '/assets/about_hero.jpg',
    alt: '',
    enabled: false,
    text: {
      eyebrow: '24/7 TRAVEL DESK',
      heading: 'Connect With Kumaran Elite Travels',
      highlight: 'Kumaran Elite',
      description:
        'Need an airport pickup, outstation cab, Tempo Traveller, or custom South India tour quote? Reach our Tiruchirappalli travel desk anytime by phone, WhatsApp, or email.',
      ...noButtons,
    },
    parts: plain,
  },
  // The Booking page (/booking): the About page's compact banner. Its card is on Contact settings
  // (the page's WhatsApp number is set there too).
  booking: {
    key: 'booking',
    adminPath: '/admin/contact',
    publicPath: '/booking',
    label: 'Booking page',
    image: '/assets/hero_bg_1.jpg',
    alt: 'Kumaran Elite Travels taxi on a hill road',
    enabled: true,
    text: {
      eyebrow: 'BOOK ONLINE',
      heading: 'Book Your Ride',
      highlight: 'Your Ride',
      description: 'Choose your service, share your trip details and we will confirm your booking on WhatsApp.',
      ...noButtons,
    },
    parts: plain,
  },
};

/** Cache tag of one page's hero: a save refreshes that page only. */
export const pageHeroTag = (key: PageHeroKey) => `page-hero:${key}`;

/** The hero a page has before anything is saved: the image it uses today. */
export function defaultPageHero(key: PageHeroKey): PageHero {
  const p = PAGE_HERO_PAGES[key];
  return { enabled: p.enabled, mode: 'single', image: p.image, image_mobile: null, image_alt: p.alt, slides: [], interval: DEFAULT_INTERVAL, text: {} };
}

/** A stored row (or nothing) → PageHero. A missing row or broken values fall back to the page's current image. */
export function normalizePageHero(key: PageHeroKey, row: Record<string, unknown> | null | undefined): PageHero {
  if (!row) return defaultPageHero(key);
  const p = PAGE_HERO_PAGES[key];
  const banner = normalizeBannerFields(row, p.image, p.alt);
  return { ...banner, enabled: typeof row.enabled === 'boolean' ? row.enabled : p.enabled, text: normalizeStoredText(row) };
}

/**
 * Validates the admin editor's JSON on the server (and in the browser before saving). With the
 * image switched off, an image is not required (Contact and Gallery have none until one is chosen).
 */
export function parsePageHeroInput(key: PageHeroKey, input: unknown): { data: PageHeroInput; errors: BannerErrors } {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: BannerErrors = {};
  if (typeof i.enabled !== 'boolean') errors.enabled = 'Choose whether the banner image is shown.';
  const enabled = i.enabled !== false;
  const { data, errors: bannerErrors } = parseAboutBannerInput(i, { requireImage: enabled });
  const { data: text, errors: textErrors } = parseHeroTextInput(i, PAGE_HERO_PAGES[key].parts);
  return { data: { ...data, enabled, ...text }, errors: { ...errors, ...bannerErrors, ...textErrors } };
}

/** PageHero → page_hero row (column names). */
export function pageHeroRow(key: PageHeroKey, h: PageHeroInput) {
  return {
    ...heroTextColumns(h, PAGE_HERO_PAGES[key].parts),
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
