import type { MetadataRoute } from 'next';
import { getSiteContent } from '@/lib/content';
import { absoluteUrl } from '@/lib/site';

/**
 * /sitemap.xml (robots.txt points here): the public pages, the Booking page and every published
 * package. Rebuilt with the site content (an admin save refreshes it) and at least hourly.
 */
export const revalidate = 3600;

const PAGES = ['/', '/about', '/services', '/packages', '/destinations', '/gallery', '/vehicles', '/contact', '/booking'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const c = await getSiteContent();
  const packages = c.packages.filter((p) => p.is_published).map((p) => `/packages/${p.slug}`);
  return [...PAGES, ...packages].map((path) => ({
    url: absoluteUrl(path),
    changeFrequency: 'weekly',
    priority: path === '/' ? 1 : path.startsWith('/packages/') ? 0.6 : 0.8,
  }));
}
