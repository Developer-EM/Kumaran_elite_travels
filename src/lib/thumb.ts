/**
 * A small copy of an image for an admin thumbnail (160 × 112 px slots), through Next.js' image
 * optimizer. Safe in browser code: unlike images.ts it carries no build-time image list.
 * Same rules as images.ts: same-site paths and the Supabase "media" bucket only; others as-is.
 */
export function thumbUrl(src: string, width = 384): string {
  if (!src || /\.(svg|gif)(\?|$)/i.test(src)) return src;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const local = src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/_next/');
  const media = Boolean(base) && src.startsWith(`${base}/storage/v1/object/public/media/`);
  return local || media ? `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75` : src;
}
