/**
 * Site-wide settings that are not contact details: the top (utility) bar's background colour.
 * Stored as the page_content document "site_settings" (no migration needed), edited on the
 * admin's Contact settings page. Shared by the public renderer, the admin API (server-side
 * validation) and the admin editor (same rules in the browser). Pure functions.
 *
 * A missing document, or an invalid colour, means the bar's original look (white).
 */
import { contrastRatio } from './hero';

export interface SiteSettings {
  /** #rrggbb background of the top bar (phone numbers, Contact Us). */
  topbar_bg: string;
}

export const DEFAULT_TOPBAR_BG = '#ffffff';
const HEX = /^#[0-9a-f]{6}$/i;

const hexOrDefault = (v: unknown): string => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : DEFAULT_TOPBAR_BG);

export function normalizeSiteSettings(doc: unknown): SiteSettings {
  const d = (doc && typeof doc === 'object' ? doc : {}) as Record<string, unknown>;
  return { topbar_bg: hexOrDefault(d.topbar_bg) };
}

/**
 * Text and icon colour for a background: black or white, whichever contrasts more. One of the
 * two is always at least 4.58:1 against any colour, so the bar stays readable.
 */
export function readableTextOn(bg: string): '#000000' | '#ffffff' {
  return contrastRatio(bg, '#000000') >= contrastRatio(bg, '#ffffff') ? '#000000' : '#ffffff';
}

export type SettingsErrors = Record<string, string>;

/** Validates the admin editor's JSON. */
export function parseSiteSettingsInput(input: unknown): { data: SiteSettings; errors: SettingsErrors } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: SettingsErrors = {};
  const raw = typeof i.topbar_bg === 'string' ? i.topbar_bg.trim() : '';
  if (!HEX.test(raw)) errors.topbar_bg = 'Enter a colour as #RRGGBB, e.g. #ffffff.';
  return { data: { topbar_bg: hexOrDefault(raw) }, errors };
}
