const PRODUCTION_URL = 'https://kumaranelitetravels.in';

/**
 * Canonical site origin, e.g. https://kumaranelitetravels.in (no trailing slash), from
 * NEXT_PUBLIC_SITE_URL. On a Vercel deployment a localhost value (copied from .env.local) is
 * ignored, so canonical links, Open Graph URLs and the sitemap never point to localhost.
 */
export function siteUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(configured);
  const url = !configured || (local && process.env.VERCEL) ? PRODUCTION_URL : configured;
  return url.replace(/\/+$/, '');
}

/**
 * A public address (canonical links, share images, structured data, sitemap). A production build
 * never publishes a localhost address, even when made with .env.local.
 */
export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin = siteUrl();
  const publicOrigin = process.env.NODE_ENV === 'production' && /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|$)/i.test(origin) ? PRODUCTION_URL : origin;
  return publicOrigin + (path.startsWith('/') ? path : `/${path}`);
}
