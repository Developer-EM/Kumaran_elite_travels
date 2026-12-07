/**
 * Home page section settings: the Gallery background and the "Write a Google review" link.
 * Stored as the page_content document "home_sections" (same table as the About page, the home
 * "About us" block and the stats strip). Shared by the public renderer, the admin API
 * (server-side validation) and the admin editors (same rules in the browser). Pure functions.
 *
 * A missing document, or a missing key in it, means "the look the site had before these
 * settings existed": a #171719 Gallery background and the business's Google review link.
 */

export type GalleryBackgroundMode = 'color' | 'blur';

export interface GalleryBackground {
  mode: GalleryBackgroundMode;
  /** #rrggbb, used in "color" mode (and behind the image while it loads in "blur" mode). */
  color: string;
}

export interface HomeSections {
  gallery_background: GalleryBackground;
  /** https:// link, or '' to hide the button. */
  google_review_url: string;
}

export const DEFAULT_GALLERY_COLOR = '#171719';
export const DEFAULT_GOOGLE_REVIEW_URL = 'https://g.page/r/CRXlIEHOCYp6EAI/review';
export const MAX_REVIEW_URL = 500;

const HEX = /^#[0-9a-f]{6}$/i;

/** True for an absolute https:// URL with a host and no whitespace, quotes or angle brackets. */
export function isHttpsUrl(value: string): boolean {
  if (!value || value.length > MAX_REVIEW_URL || /[\s"'<>\\]/.test(value)) return false;
  if (!/^https:\/\//i.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && Boolean(u.hostname) && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function normalizeHomeSections(doc: unknown): HomeSections {
  const d = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>;
  const g = (d.gallery_background && typeof d.gallery_background === 'object' ? d.gallery_background : {}) as Record<string, unknown>;
  const color = typeof g.color === 'string' && HEX.test(g.color.trim()) ? g.color.trim().toLowerCase() : DEFAULT_GALLERY_COLOR;
  const mode: GalleryBackgroundMode = g.mode === 'blur' ? 'blur' : 'color';
  // Never saved → the default link. Saved as '' → no button. Anything invalid → no button.
  const raw = d.google_review_url;
  const google_review_url = raw === undefined ? DEFAULT_GOOGLE_REVIEW_URL : typeof raw === 'string' && isHttpsUrl(raw.trim()) ? raw.trim() : '';
  return { gallery_background: { mode, color }, google_review_url };
}

export type SectionErrors = Record<string, string>;

/**
 * Validates a partial update from the admin. Only the keys present are checked and returned,
 * so the Gallery editor and the Google link editor can save independently.
 */
export function parseHomeSectionsInput(input: unknown): { data: Partial<HomeSections>; errors: SectionErrors } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const data: Partial<HomeSections> = {};
  const errors: SectionErrors = {};

  if ('gallery_background' in i) {
    const g = (i.gallery_background && typeof i.gallery_background === 'object' ? i.gallery_background : {}) as Record<string, unknown>;
    const mode = g.mode === 'color' || g.mode === 'blur' ? g.mode : null;
    if (!mode) errors['gallery_background.mode'] = 'Choose "Colour" or "Blurred gallery photo".';
    const color = typeof g.color === 'string' ? g.color.trim() : '';
    if (!HEX.test(color)) errors['gallery_background.color'] = 'Enter a colour as #RRGGBB, e.g. #171719.';
    if (mode && HEX.test(color)) data.gallery_background = { mode, color: color.toLowerCase() };
  }

  if ('google_review_url' in i) {
    const url = typeof i.google_review_url === 'string' ? i.google_review_url.trim() : '';
    if (url && !isHttpsUrl(url)) errors.google_review_url = `Enter a full https:// link (at most ${MAX_REVIEW_URL} characters), or leave it empty to hide the button.`;
    else data.google_review_url = url;
  }

  if (!('gallery_background' in i) && !('google_review_url' in i)) errors.form = 'Nothing to save.';
  return { data, errors };
}
