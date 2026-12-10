/**
 * Responsive image URLs through Next.js' built-in optimizer (/_next/image): resized, and served
 * as AVIF or WebP to browsers that accept them (next.config.ts → images.formats). Only same-site
 * paths and the Supabase "media" bucket are optimized (next.config.ts allows exactly that
 * bucket); anything else is used as-is.
 */
/** Must be widths Next.js allows (its default deviceSizes). */
export const HERO_WIDTHS = [640, 750, 828, 1080, 1200, 1920, 2048, 3840];
/** Widths for lazily loaded photos: the same, plus small ones for tiles on phones. */
export const PHOTO_WIDTHS = [256, 384, ...HERO_WIDTHS];
/** Widths for photos in cards and thumbnails (Next.js' default imageSizes and deviceSizes). */
export const CARD_WIDTHS = [256, 384, 640, 828, 1200];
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

/** Production: the site's own photos, resized at build time (scripts/build-assets.ts). */
const LOCAL_IMAGES: Record<string, [string, number[]]> = JSON.parse(process.env.LOCAL_IMAGES || '{}');

export function optimizedUrl(src: string, width: number): string {
  const local = Object.hasOwn(LOCAL_IMAGES, src) ? LOCAL_IMAGES[src] : null;
  if (local) return `${local[0]}-${local[1].find((w) => w >= width) ?? local[1][local[1].length - 1]}.webp`;
  return isOptimizable(src) ? `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${QUALITY}` : src;
}

/**
 * srcset for an image whose natural width is known (or not). Never offers a candidate wider
 * than the file: the optimizer does not enlarge, so the first allowed width at or above the
 * natural width returns the original size, and is labelled with that real width.
 */
export function srcSet(src: string, naturalWidth?: number | null, widths: number[] = HERO_WIDTHS): string {
  if (!isOptimizable(src)) return '';
  if (!naturalWidth) return widths.map((w) => `${optimizedUrl(src, w)} ${w}w`).join(', ');
  const below = widths.filter((w) => w < naturalWidth);
  const top = widths.find((w) => w >= naturalWidth) ?? widths[widths.length - 1];
  return [...below.map((w) => `${optimizedUrl(src, w)} ${w}w`), `${optimizedUrl(src, top)} ${Math.min(naturalWidth, top)}w`].join(', ');
}

/** The single URL for `src` closest to (not above) the natural width, for the <img src> fallback. */
export function fallbackUrl(src: string, naturalWidth?: number | null): string {
  if (!naturalWidth) return optimizedUrl(src, 1920);
  return optimizedUrl(src, HERO_WIDTHS.find((w) => w >= naturalWidth) ?? HERO_WIDTHS[HERO_WIDTHS.length - 1]);
}

/**
 * The AVIF versions of srcSet() for a photo of the site itself (production builds; '' otherwise:
 * /_next/image already picks AVIF by itself). For <source type="image/avif">.
 */
export function avifSrcSet(src: string, naturalWidth?: number | null): string {
  if (!Object.hasOwn(LOCAL_IMAGES, src) || LOCAL_IMAGES[src][1].every((w) => w < HERO_WIDTHS[0])) return '';
  return srcSet(src, naturalWidth).replaceAll('.webp ', '.avif ');
}
