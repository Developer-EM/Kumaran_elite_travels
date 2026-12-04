/**
 * Responsive image URLs through Next.js' built-in optimizer (/_next/image): resized, and served
 * as WebP to browsers that accept it. Only same-site paths and the Supabase "media" bucket are
 * optimized (next.config.ts allows exactly that bucket); anything else is used as-is.
 */
export const HERO_WIDTHS = [640, 828, 1080, 1200, 1920, 2048];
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

export function srcSet(src: string, widths = HERO_WIDTHS): string {
  return isOptimizable(src) ? widths.map((w) => `${optimizedUrl(src, w)} ${w}w`).join(', ') : '';
}
