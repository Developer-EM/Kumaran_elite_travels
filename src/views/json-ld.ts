/**
 * Structured data (schema.org JSON-LD) of the public pages, for search and answer engines.
 * One @graph per page: the business and the website on every page, plus what that page shows.
 * Built only from the content the page itself renders; nothing is stated here that the site does
 * not say (no ratings, no prices without a price, no FAQ).
 */
import type { ContactInfo, Package, Place, Service, Vehicle } from '@/content/types';
import { absoluteUrl } from '@/lib/site';

type Node = Record<string, unknown>;

const NAME = 'Kumaran Elite Travels';
const ORG_ID = () => ({ '@id': absoluteUrl('/#organization') });
const WEBSITE_ID = () => ({ '@id': absoluteUrl('/#website') });

/** Where the business operates, as the site says (Tamil Nadu, Kerala circuits, South India). */
const AREA_SERVED = [
  { '@type': 'State', name: 'Tamil Nadu' },
  { '@type': 'State', name: 'Kerala' },
  { '@type': 'Place', name: 'South India' },
];

const webLink = (u: unknown): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim());
const image = (src: string | null | undefined) => (src?.trim() ? absoluteUrl(src.trim()) : undefined);

function organization(c: ContactInfo): Node {
  const sameAs = Object.values(c.social ?? {}).filter(webLink);
  return {
    '@type': ['Organization', 'TravelAgency'],
    ...ORG_ID(),
    name: NAME,
    url: absoluteUrl('/'),
    logo: { '@type': 'ImageObject', url: absoluteUrl('/assets/kumaran_logo.png'), width: 1600, height: 1600 },
    image: absoluteUrl('/assets/kumaran_logo.png'),
    description: 'Tours and travels company in Tiruchirappalli (Trichy) offering taxi services, airport transfers, outstation trips, vehicle rental with driver and South India tour packages.',
    foundingDate: '2012',
    telephone: c.phones[0]?.display,
    email: c.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: c.street_address,
      addressLocality: c.locality,
      addressRegion: c.region,
      postalCode: c.postal_code,
      addressCountry: c.country_code,
    },
    hasMap: webLink(c.map_link_url) ? c.map_link_url : undefined,
    openingHours: c.opening_hours,
    contactPoint: c.phones.map((p) => ({ '@type': 'ContactPoint', contactType: 'reservations', telephone: p.display, areaServed: 'IN' })),
    areaServed: AREA_SERVED,
    // Shown on the Home banner (Ministry of Tourism logo) and stated on the About page.
    hasCredential: {
      '@type': 'EducationalOccupationalCredential',
      name: 'Certified by the Ministry of Tourism, Government of India',
      credentialCategory: 'certification',
      recognizedBy: { '@type': 'GovernmentOrganization', name: 'Ministry of Tourism, Government of India' },
    },
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export interface PageLd {
  path: string;
  title: string;
  description: string;
  /** Breadcrumb after Home, ending with this page. Empty on the Home page. */
  trail: { name: string; path: string }[];
  type?: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';
  /** What the page shows: services, packages, a trip… */
  nodes?: Node[];
}

/** The page's JSON-LD document. */
export function pageGraph(c: ContactInfo, p: PageLd): Node {
  const url = absoluteUrl(p.path);
  const crumbs = [{ name: 'Home', path: '/' }, ...p.trail];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization(c),
      { '@type': 'WebSite', ...WEBSITE_ID(), name: NAME, url: absoluteUrl('/'), inLanguage: 'en-IN', publisher: ORG_ID() },
      {
        '@type': p.type ?? 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: p.title,
        description: p.description,
        inLanguage: 'en-IN',
        isPartOf: WEBSITE_ID(),
        about: ORG_ID(),
        ...(p.trail.length ? { breadcrumb: { '@id': `${url}#breadcrumb` } } : {}),
      },
      ...(p.trail.length
        ? [
            {
              '@type': 'BreadcrumbList',
              '@id': `${url}#breadcrumb`,
              itemListElement: crumbs.map((b, i) => ({ '@type': 'ListItem', position: i + 1, name: b.name, item: absoluteUrl(b.path) })),
            },
          ]
        : []),
      ...(p.nodes ?? []),
    ],
  };
}

const serviceBase = () => ({ provider: ORG_ID(), areaServed: AREA_SERVED });

/** Services page: one Service per card. */
export const serviceNodes = (list: Service[]): Node[] =>
  list.map((s) => ({
    '@type': 'Service',
    '@id': absoluteUrl(`/services#svc-${s.slug}`),
    url: absoluteUrl(`/services#svc-${s.slug}`),
    name: s.title,
    serviceType: s.title,
    description: s.summary,
    image: image(s.image),
    ...serviceBase(),
  }));

/** Vehicles page: the rental service, with the fleet as its catalogue. */
export const vehicleNodes = (list: Vehicle[]): Node[] =>
  list.length
    ? [
        {
          '@type': 'Service',
          '@id': absoluteUrl('/vehicles#rental'),
          url: absoluteUrl('/vehicles'),
          name: 'Vehicle rental with driver',
          serviceType: 'Vehicle rental with driver',
          description: 'Every vehicle in our fleet is available with an experienced local driver for point-to-point or multi-day travel.',
          ...serviceBase(),
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: 'Available vehicles',
            itemListElement: list.map((v) => ({
              '@type': 'Offer',
              itemOffered: { '@type': 'Service', name: `${v.name} with driver`, category: v.category_label || undefined, description: v.summary || undefined, image: image(v.image) },
            })),
          },
        },
      ]
    : [];

/** Packages page: the list of packages, each linked to its own page. */
export const packageListNodes = (list: Package[]): Node[] =>
  list.length
    ? [
        {
          '@type': 'ItemList',
          '@id': absoluteUrl('/packages#list'),
          name: 'South India Tour Packages',
          numberOfItems: list.length,
          itemListElement: list.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.title, url: absoluteUrl(`/packages/${encodeURIComponent(p.slug)}`) })),
        },
      ]
    : [];

/** Destinations page: the places, as shown on their cards. */
export const destinationNodes = (list: Place[]): Node[] =>
  list.length
    ? [
        {
          '@type': 'ItemList',
          '@id': absoluteUrl('/destinations#list'),
          name: 'South India destinations',
          numberOfItems: list.length,
          itemListElement: list.map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            item: { '@type': 'TouristDestination', name: p.name, description: p.summary, image: image(p.image), url: absoluteUrl(`/destinations#dest-${p.slug}`) },
          })),
        },
      ]
    : [];

/**
 * A package's page: the trip. schema.org has no duration on a trip, so it is said in the
 * description. The itinerary and the price appear only when the package has them.
 */
export function tripNode(p: Package): Node {
  const url = absoluteUrl(`/packages/${encodeURIComponent(p.slug)}`);
  const days = [...(p.itinerary ?? [])].filter((d) => d.title || d.description).sort((a, b) => a.day - b.day);
  const images = [...new Set([p.image, ...(p.gallery ?? [])].map(image).filter(Boolean))];
  const duration = p.duration_label?.trim();
  return {
    '@type': 'TouristTrip',
    '@id': `${url}#trip`,
    url,
    name: p.title,
    description: [(p.description || p.summary || '').replace(/\s+/g, ' ').trim(), duration ? `Duration: ${duration}.` : ''].filter(Boolean).join(' '),
    ...(images.length ? { image: images } : {}),
    provider: ORG_ID(),
    ...(days.length
      ? {
          itinerary: {
            '@type': 'ItemList',
            numberOfItems: days.length,
            itemListElement: days.map((d, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: d.title ? `Day ${d.day}: ${d.title}` : `Day ${d.day}`,
              ...(d.description ? { description: d.description } : {}),
            })),
          },
        }
      : {}),
    // The page says "From ₹…": the lowest price, not a fixed one.
    ...(typeof p.price_amount === 'number' && p.price_amount > 0
      ? { offers: { '@type': 'AggregateOffer', lowPrice: p.price_amount, priceCurrency: 'INR', url, seller: ORG_ID() } }
      : {}),
  };
}
