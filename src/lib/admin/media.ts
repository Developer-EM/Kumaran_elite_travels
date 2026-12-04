/** Upload rules, shared by the upload endpoints and their tests. Mirrors the bucket settings in the migrations. */
export const MEDIA_BUCKET = 'media';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Hero videos (MP4/WebM). The bucket itself allows 25 MB (20261204000000_hero_media_announcement.sql). */
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
/** Above this the admin editor warns that the video will load slowly on phones. */
export const VIDEO_WARN_BYTES = 10 * 1024 * 1024;
/** Hero images are resized to fit within this many pixels and stored as WebP. */
export const HERO_IMAGE_MAX_SIDE = 2560;

/** Identifies the image type from the file's first bytes (the browser-supplied type is not trusted). */
export function detectImageType(b: Uint8Array): { mime: string; ext: string } | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...b.slice(start, end));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: 'image/png', ext: 'png' };
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (b.length >= 12 && ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12))) return { mime: 'image/avif', ext: 'avif' };
  return null;
}

/** MP4 (ISO base media, not an AVIF/HEIF still image) or WebM (EBML header + "webm" doctype). */
export function detectVideoType(b: Uint8Array): { mime: string; ext: string } | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...b.slice(start, end));
  if (b.length >= 12 && ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (['avif', 'avis', 'heic', 'heix', 'mif1', 'msf1'].includes(brand)) return null;
    return { mime: 'video/mp4', ext: 'mp4' };
  }
  if (b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) {
    const head = ascii(0, Math.min(b.length, 64));
    if (head.includes('webm')) return { mime: 'video/webm', ext: 'webm' };
  }
  return null;
}

/** Paths the CMS itself creates: uploads/<date>-<id>.<ext>. Anything else is refused. */
export function isMediaPath(path: string): boolean {
  return /^uploads\/[A-Za-z0-9._-]+$/.test(path) && !path.includes('..');
}
