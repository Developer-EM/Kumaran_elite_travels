/**
 * Gallery bulk upload rules, shared by the admin panel (browser checks before uploading) and the
 * API route that creates the items (server checks). Pure functions.
 * Same limits as the single photo upload: JPEG, PNG, WebP or AVIF, up to 5 MB each.
 */
export const BULK_MAX_FILES = 20;
export const BULK_MAX_BYTES = 5 * 1024 * 1024;
export const BULK_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
export const BULK_ORDER_STEP = 10;
const TYPES = BULK_ACCEPT.split(',');
const EXT = /\.(jpe?g|png|webp|avif)$/i;
const TITLE_MAX = 120;
const CATEGORY_MAX = 80;
const ORDER_MAX = 1_000_000;

/** Why a chosen file cannot be queued, or null when it can. */
export function rejectReason(file: { name: string; size: number; type: string }, queuedNames: Set<string>, queuedCount: number): string | null {
  // Some systems give no type; then the extension decides (the server checks the bytes anyway).
  const typeOk = file.type ? TYPES.includes(file.type) : EXT.test(file.name);
  if (!typeOk) return 'Not a JPEG, PNG, WebP or AVIF image.';
  if (file.size > BULK_MAX_BYTES) return `Larger than 5 MB (${(file.size / 1024 / 1024).toFixed(1)} MB).`;
  if (file.size === 0) return 'The file is empty.';
  if (queuedNames.has(file.name.toLowerCase())) return 'A file with this name is already in the list.';
  if (queuedCount >= BULK_MAX_FILES) return `Over the limit of ${BULK_MAX_FILES} photos per batch.`;
  return null;
}

/** Title from a file name: no extension, dashes/underscores as spaces, first letter capital. */
export function titleFromFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
  const clean = sanitizeText(base, TITLE_MAX);
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : '';
}

/** Plain one-line text: no control characters, single spaces, trimmed, length-capped. */
export function sanitizeText(value: string, max: number): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

export interface BulkItemInput {
  image: string;
  title: string;
  category: string;
  sort_order: number;
  is_published: boolean;
  show_in_home_carousel: boolean;
}

/**
 * Validates one item to create. `imagePrefix` is the public URL of the media bucket's uploads
 * folder: only images uploaded through the admin can be used.
 */
export function parseBulkItem(input: unknown, imagePrefix: string): { data: BulkItemInput | null; error?: string } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const image = typeof i.image === 'string' ? i.image.trim() : '';
  const rest = image.slice(imagePrefix.length);
  if (!imagePrefix || !image.startsWith(imagePrefix) || !/^[A-Za-z0-9._-]+$/.test(rest) || rest.includes('..')) return { data: null, error: 'Invalid image.' };
  if (typeof i.title !== 'string' || typeof i.category !== 'string') return { data: null, error: 'Invalid title or category.' };
  if (typeof i.is_published !== 'boolean' || typeof i.show_in_home_carousel !== 'boolean') return { data: null, error: 'Invalid published or featured value.' };
  const order = i.sort_order;
  if (typeof order !== 'number' || !Number.isInteger(order) || order < 0 || order > ORDER_MAX) return { data: null, error: 'Invalid order.' };
  return {
    data: {
      image,
      title: sanitizeText(i.title, TITLE_MAX),
      category: sanitizeText(i.category, CATEGORY_MAX),
      sort_order: order,
      is_published: i.is_published,
      show_in_home_carousel: i.show_in_home_carousel,
    },
  };
}
