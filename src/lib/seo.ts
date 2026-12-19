/**
 * Search and share metadata of the public pages: title, description and share image.
 *
 * The stored SEO record (seo_meta) wins wherever it has been changed. Where it still holds the
 * day-one text (src/content/seed-data.ts), the tuned text below is used instead: titles of about
 * 50–60 characters and descriptions of about 140–160, so search results do not cut them off.
 */
import type { ContactInfo, Package, SeoMeta, SiteContent } from '@/content/types';
import { seoMeta } from '@/content/seed-data';

export type SeoPageKey = 'home' | 'about' | 'services' | 'packages' | 'destinations' | 'vehicles' | 'gallery' | 'contact' | 'booking';

const BRAND = 'Kumaran Elite Travels';
const MAX_TITLE = 60;
const MAX_DESCRIPTION = 160;

interface PageSeo {
  title: string;
  description: string | ((c: ContactInfo) => string);
  /** A landscape photo already on the site: the square logo is cropped in large share cards. */
  image: string;
}

const PAGE_SEO: Record<SeoPageKey, PageSeo> = {
  home: {
    title: `${BRAND} | Trichy Taxi & South India Tours`,
    description:
      'Book South India tour packages, airport transfers, outstation taxis and Tempo Travellers with Kumaran Elite Travels, Trichy. Open 24/7 by phone and WhatsApp.',
    image: '/assets/hero_bg_1.jpg',
  },
  about: {
    title: `About ${BRAND} | Trichy Tours & Taxi Since 2012`,
    description:
      'Kumaran Elite Travels is a Trichy tours and travels company, serving families, pilgrims and corporate groups across Tamil Nadu and South India since 2012.',
    image: '/assets/about_hero.jpg',
  },
  services: {
    title: `Taxi & Tour Services in Trichy | ${BRAND}`,
    description:
      'Airport transfers, one way and outstation taxis, temple and family tours, hotel assistance, corporate travel and tourist bus booking from Trichy, Tamil Nadu.',
    image: '/assets/hero_vehicle.jpg',
  },
  packages: {
    title: `South India Tour Packages | ${BRAND}, Trichy`,
    description:
      'South India tour packages from Trichy: Munnar, Ooty, Kodaikanal, Rameswaram, Madurai, Kanyakumari and more, planned around your travel dates and group size.',
    image: '/assets/nilgiri.jpg',
  },
  destinations: {
    title: `South India Destinations from Trichy | ${BRAND}`,
    description:
      'Places to visit from Trichy by taxi or tour package: Ooty, Kodaikanal, Munnar in Kerala, Rameswaram, Madurai, Kanyakumari, Nilgiris, Chennai and Coimbatore.',
    image: '/assets/munnar.jpg',
  },
  vehicles: {
    title: `Tempo Traveller & Car Rental Trichy | ${BRAND}`,
    description:
      'Hire a Tempo Traveller, Innova Hycross, XUV700, sedan or Swift with driver in Trichy for airport transfers, outstation trips, family and group tours.',
    image: '/assets/sedan.jpg',
  },
  gallery: {
    title: `South India Tour Photo Gallery | ${BRAND}`,
    description:
      'Photos from journeys with Kumaran Elite Travels, Trichy: group trips, hill stations, temple towns and coastal getaways across Tamil Nadu and South India.',
    image: '/assets/heritage.jpg',
  },
  contact: {
    title: `Contact ${BRAND} | Trichy Taxi & Tour Desk`,
    // Built from the contact settings, so a changed number never stays behind in search results.
    description: (c) =>
      `${c.phones[0] ? `Call ${BRAND} on ${c.phones[0].display}` : `Contact ${BRAND}`} for taxis and tour packages, 24/7. Message us on WhatsApp or visit our Madurai Road office in Trichy.`,
    image: '/assets/hero_bg_1.jpg',
  },
  booking: {
    title: `Book a Taxi or Tour in Trichy | ${BRAND}`,
    description:
      'Book an airport transfer, one way taxi, outstation cab, tour package or Tempo Traveller in Trichy. Share your trip details and confirm on WhatsApp, 24/7.',
    image: '/assets/hero_bg_2.jpg',
  },
};

const DAY_ONE = new Map(seoMeta.map((s) => [s.page_key, s]));

/** The page's metadata: the stored record, with the tuned text where the day-one text was never changed. */
export function pageSeo(key: SeoPageKey, c: SiteContent): SeoMeta {
  const stored = c.seo[key];
  const dayOne = DAY_ONE.get(key);
  const tuned = PAGE_SEO[key];
  const pick = (field: 'title' | 'description' | 'og_title' | 'og_description' | 'og_image', fallback: string) => {
    const value = stored?.[field]?.trim();
    return value && value !== dayOne?.[field] ? value : fallback;
  };
  const title = pick('title', tuned.title);
  const description = pick('description', typeof tuned.description === 'string' ? tuned.description : tuned.description(c.contact));
  return {
    page_key: key,
    title,
    description,
    keywords: stored?.keywords ?? '',
    og_title: pick('og_title', title),
    og_description: pick('og_description', description),
    og_image: pick('og_image', tuned.image),
  };
}

/** Cuts at a word, with an ellipsis, only when the text is too long for a search result. */
function clip(text: string, max: number): string {
  const s = text.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max).replace(/\s+\S*$/, '').replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** The first candidate that fits, else the last one. */
const firstFit = (max: number, candidates: string[]) => candidates.find((s) => s.length <= max) ?? candidates[candidates.length - 1];

/** A package page's metadata, from the package's own fields (its SEO title and description win). */
export function packageSeo(p: Package, c: SiteContent): SeoMeta {
  const name = /\bpackage\b/i.test(p.title) ? p.title : /\btour$/i.test(p.title) ? `${p.title} Package` : `${p.title} Tour Package`;
  const summary = clip(p.summary || p.description || '', MAX_DESCRIPTION);
  const duration = p.duration_label?.trim();
  const from = /\btrichy\b/i.test(summary) ? '' : ' from Trichy';
  const description = summary
    ? firstFit(MAX_DESCRIPTION, [
        ...(duration ? [`${summary} ${duration} tour package${from}.`, `${summary} ${duration}${from}.`, `${summary} ${duration}.`] : []),
        ...(from ? [`${summary} Tour package${from}.`] : []),
        summary,
      ])
    : pageSeo('packages', c).description;
  return {
    page_key: `package:${p.slug}`,
    title: p.seo_title || firstFit(MAX_TITLE, [`${name} from Trichy | ${BRAND}`, `${name} | ${BRAND}`]),
    description: p.seo_description || description,
    keywords: c.seo.packages?.keywords ?? '',
    og_title: p.seo_title || p.title,
    og_description: p.seo_description || description,
    og_image: p.og_image || p.image || pageSeo('packages', c).og_image,
  };
}

/** Titles that say nothing about the photo: empty, "new", or the uploaded file's name. */
const FILE_NAME_TITLE = /^(new|photo|image|untitled|\d+)?$|^(whatsapp (image|video)|img|dsc|dscn|pxl|screenshot|image|photo)[\s_-]*\(?\d|\.(jpe?g|png|webp|heic)$/i;

/** Alt text for a gallery photo: its own title and caption, unless the title is only a file name. */
export function galleryAlt(title: string, caption: string, n: number): string {
  const name = FILE_NAME_TITLE.test(title.trim()) ? '' : title.trim();
  const text = caption.trim();
  if (name) return text ? `${name} — ${text}` : name;
  return text || `${BRAND} tour photo ${n}`;
}
