/** Image upload rules, shared by the upload action and its tests. Mirrors the bucket settings in the migration. */
export const MEDIA_BUCKET = 'media';
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** Identifies the image type from the file's first bytes (the browser-supplied type is not trusted). */
export function detectImageType(b: Uint8Array): { mime: string; ext: string } | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...b.slice(start, end));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: 'image/png', ext: 'png' };
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (b.length >= 12 && ascii(4, 8) === 'ftyp' && ['avif', 'avis'].includes(ascii(8, 12))) return { mime: 'image/avif', ext: 'avif' };
  return null;
}

/** Paths the CMS itself creates: uploads/<date>-<id>.<ext>. Anything else is refused. */
export function isMediaPath(path: string): boolean {
  return /^uploads\/[A-Za-z0-9._-]+$/.test(path) && !path.includes('..');
}
