/**
 * Gallery page cover image: an optional photo beside the title in the Gallery page hero.
 * Stored in the page_content document "site_settings" (keys gallery_cover_image and
 * gallery_cover_alt; no migration needed), edited on the admin's Gallery page. Shared by the
 * public renderer, the admin API (server-side validation) and the admin editor (same rules in
 * the browser). Pure functions.
 *
 * No image (missing document, empty or invalid value) = no cover: the page looks as before.
 */
import type { ImageSize } from '@/content/types';
import { MAX_ALT } from './hero';

export interface GalleryCover {
  /** Uploaded image URL, or null for no cover. */
  image: string | null;
  alt: string;
  /** Natural pixel size, added by the content loader (width/height attributes). */
  size?: ImageSize | null;
}

/** Alt text when the admin leaves it empty. */
export const DEFAULT_GALLERY_COVER_ALT = 'Kumaran Elite Travels gallery';

const MEDIA_URL = /^(https:\/\/|\/(?!\/))[^\s"'<>]*$/;
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const urlOrNull = (v: unknown): string | null => {
  const s = str(v);
  return s && s.length <= 2000 && MEDIA_URL.test(s) ? s : null;
};

export function normalizeGalleryCover(doc: unknown): GalleryCover {
  const d = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>;
  return { image: urlOrNull(d.gallery_cover_image), alt: str(d.gallery_cover_alt).slice(0, MAX_ALT) };
}

export type GalleryCoverErrors = Record<string, string>;

/** Validates the admin editor's JSON: { gallery_cover_image: url | null, gallery_cover_alt }. */
export function parseGalleryCoverInput(input: unknown): {
  data: { gallery_cover_image: string | null; gallery_cover_alt: string };
  errors: GalleryCoverErrors;
} {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: GalleryCoverErrors = {};
  const raw = str(i.gallery_cover_image);
  const image = raw ? urlOrNull(raw) : null;
  if (raw && !image) errors.gallery_cover_image = 'Use an uploaded file, a path starting with /, or an https:// link.';
  const alt = str(i.gallery_cover_alt);
  if (alt.length > MAX_ALT) errors.gallery_cover_alt = `At most ${MAX_ALT} characters.`;
  return { data: { gallery_cover_image: image, gallery_cover_alt: alt.slice(0, MAX_ALT) }, errors };
}
