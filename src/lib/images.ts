/**
 * Responsive image URLs through Next.js' built-in optimizer (/_next/image): resized, and served
 * as AVIF or WebP to browsers that accept them (next.config.ts → images.formats). Only same-site
 * paths and the Supabase "media" bucket are optimized (next.config.ts allows exactly that
 * bucket); anything else is used as-is.
 */
/** Must be widths Next.js allows (its default deviceSizes). */
export const HERO_WIDTHS = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
const QUALITY = 75;

function mediaBucketPrefix(): string {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  return base ? `${base}/storage/v1/object/public/media/` : '';
}

export function isOptimizable(src: string): boolean {
  if (/\.(svg|gif)(\?|$)/i.test(src)) return false;
  if (src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/_next/')) return true;
  const prefix = mediaBucketPrefix();
  return Boolean(prefix) && src.startsWith(prefix);
}

export function optimizedUrl(src: string, width: number): string {
  return isOptimizable(src) ? `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${QUALITY}` : src;
}

/**
 * srcset for an image whose natural width is known (or not). Never offers a candidate wider
 * than the file: the optimizer does not enlarge, so the first allowed width at or above the
 * natural width returns the original size, and is labelled with that real width.
 */
export function srcSet(src: string, naturalWidth?: number | null): string {
  if (!isOptimizable(src)) return '';
  if (!naturalWidth) return HERO_WIDTHS.map((w) => `${optimizedUrl(src, w)} ${w}w`).join(', ');
  const below = HERO_WIDTHS.filter((w) => w < naturalWidth);
  const top = HERO_WIDTHS.find((w) => w >= naturalWidth) ?? HERO_WIDTHS[HERO_WIDTHS.length - 1];
  return [...below.map((w) => `${optimizedUrl(src, w)} ${w}w`), `${optimizedUrl(src, top)} ${Math.min(naturalWidth, top)}w`].join(', ');
}

/** The single URL for `src` closest to (not above) the natural width, for the <img src> fallback. */
export function fallbackUrl(src: string, naturalWidth?: number | null): string {
  if (!naturalWidth) return optimizedUrl(src, 1920);
  return optimizedUrl(src, HERO_WIDTHS.find((w) => w >= naturalWidth) ?? HERO_WIDTHS[HERO_WIDTHS.length - 1]);
}
