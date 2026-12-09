/**
 * Links of the Home "Our Services" cards (admin: Services → Home page card → Card link).
 *
 * A card may only link to something that exists, so a renamed service or a typo can never
 * produce a 404:
 *   - a public page: /, /about, /services, /packages, /destinations, /gallery, /vehicles,
 *     /contact, or /packages/<slug of a published package>;
 *   - a section of the Services page: /services#svc-<slug> (the card of a service shown there)
 *     or /services#all-services; the Packages and Vehicles lists: /packages#packages-list,
 *     /vehicles#fleet-listing;
 *   - /packages?search=<words> (the Packages page search);
 *   - an external https:// address.
 * Anything else (empty, unknown page, missing section) falls back to /services.
 * Pure functions: used by the Home renderer and by the admin when saving a service.
 */

export const SERVICE_LINK_FALLBACK = '/services';

const PAGES = new Set(['/', '/about', '/services', '/packages', '/destinations', '/gallery', '/vehicles', '/contact']);
const SECTIONS: Record<string, Set<string>> = {
  '/packages': new Set(['packages-list']),
  '/vehicles': new Set(['fleet-listing']),
};

export interface LinkTargets {
  /** Slugs of published packages (/packages/<slug>). */
  packageSlugs: Iterable<string>;
  /** Slugs of services that have a card on the Services page (published and shown there). */
  serviceSectionSlugs: Iterable<string>;
}

/** Whether a card link leads to an existing page or section. */
export function isValidServiceLink(raw: string | null | undefined, targets: LinkTargets): boolean {
  const link = (raw ?? '').trim();
  if (!link) return false;
  if (/^https:\/\/[^\s/]+\.[^\s]+$/i.test(link)) return true;
  const m = /^(\/[a-z0-9/-]*?)(?:\?([^#\s]*))?(?:#([A-Za-z0-9_-]+))?$/.exec(link);
  if (!m) return false;
  const [, rawPath, query, hash] = m;
  const path = rawPath.length > 1 ? rawPath.replace(/\/$/, '') : rawPath;

  const pkg = /^\/packages\/([a-z0-9-]+)$/.exec(path);
  if (pkg) return [...targets.packageSlugs].includes(pkg[1]) && query === undefined && hash === undefined;
  if (!PAGES.has(path)) return false;

  if (query !== undefined) {
    // Only the Packages search reads a query: ?search=<words>.
    if (path !== '/packages' || !/^search=[^&]+$/.test(query)) return false;
  }
  if (hash !== undefined) {
    if (path === '/services') {
      if (hash === 'all-services') return true;
      const slug = /^svc-([a-z0-9-]+)$/.exec(hash)?.[1];
      return !!slug && [...targets.serviceSectionSlugs].includes(slug);
    }
    return SECTIONS[path]?.has(hash) ?? false;
  }
  return true;
}

/** The link a card renders: the admin's link when it is valid, otherwise /services. */
export function resolveServiceLink(raw: string | null | undefined, targets: LinkTargets): string {
  return isValidServiceLink(raw, targets) ? (raw as string).trim() : SERVICE_LINK_FALLBACK;
}

/** The message shown in the admin when a card link would not work. */
export const SERVICE_LINK_ERROR =
  'This link does not lead to an existing page or section. Use a page (/services, /packages, /vehicles, /contact…), a Services page section (/services#svc-<service slug>) or an https:// address — or leave it empty for /services.';
