import type { MetadataRoute } from 'next';
import type { SiteContent } from '@/content/types';
import { getSiteContent } from '@/lib/content';
import { absoluteUrl } from '@/lib/site';

/**
 * /sitemap.xml (public/robots.txt points here): the public pages, the Booking page and every
 * published package. Rebuilt with the site content (an admin save refreshes it) and at least hourly.
 */
export const revalidate = 3600;

/** The page and the content it lists. Every page also shows the contact details (header, footer). */
const PAGES: [path: string, shows: (c: SiteContent) => object[]][] = [
  ['/', (c) => [...c.services, ...c.packages, ...c.vehicles, ...c.places, ...c.gallery, ...c.testimonials]],
  ['/about', () => []],
  ['/services', (c) => c.services],
  ['/packages', (c) => c.packages],
  ['/destinations', (c) => c.places],
  ['/gallery', (c) => c.gallery],
  ['/vehicles', (c) => c.vehicles],
  ['/contact', () => []],
  ['/booking', (c) => c.vehicles],
];

/** The latest updated_at of the rows (every content table has one); undefined without any. */
function lastModified(rows: object[]): string | undefined {
  const times = rows.map((r) => Date.parse(String((r as { updated_at?: unknown }).updated_at ?? ''))).filter((t) => !Number.isNaN(t));
  return times.length ? new Date(Math.max(...times)).toISOString() : undefined;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const c = await getSiteContent();
  const pages = PAGES.map(([path, shows]) => ({ path, rows: [c.contact, ...shows(c)] }));
  const packages = c.packages.filter((p) => p.is_published).map((p) => ({ path: `/packages/${p.slug}`, rows: [c.contact, p] }));
  return [...pages, ...packages].map(({ path, rows }) => ({
    url: absoluteUrl(path),
    lastModified: lastModified(rows),
    changeFrequency: 'weekly',
    priority: path === '/' ? 1 : path.startsWith('/packages/') ? 0.6 : 0.8,
  }));
}
