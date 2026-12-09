/**
 * Site-wide settings that are not contact details: the top (utility) bar's background colour.
 * Stored as the page_content document "site_settings" (no migration needed), edited on the
 * admin's Contact settings page. Shared by the public renderer, the admin API (server-side
 * validation) and the admin editor (same rules in the browser). Pure functions.
 *
 * A missing document, or an invalid colour, means the bar's original look (white).
 *
 * The top bar's phone numbers are NOT stored here: they are the first two entries of
 * contact_info.phones, the same list the footer and the Contact page show (one source of truth).
 * The admin's Top bar card edits those two entries through the same API route.
 */
import { contrastRatio } from './hero';

export interface SiteSettings {
  /** #rrggbb background of the top bar (phone numbers, Contact Us). */
  topbar_bg: string;
}

export const DEFAULT_TOPBAR_BG = '#ffffff';
const HEX = /^#[0-9a-f]{6}$/i;

/** Quick picks in the admin, taken from the site palette. */
export const TOPBAR_PRESETS: { label: string; hex: string }[] = [
  { label: 'White', hex: '#ffffff' },
  { label: 'Cream', hex: '#f6f5f2' },
  { label: 'Light gray', hex: '#f9f9f9' },
  { label: 'Dark', hex: '#171717' },
  { label: 'Gold', hex: '#c58a16' },
  { label: 'Dark gold', hex: '#7a5208' },
];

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

/**
 * The colours the public bar really uses (public/css/home.css .ket-utility): with the default
 * background no variables are set, so the original dark text and gray icons apply.
 */
export function topbarColors(bg: string): { bg: string; text: string; icon: string } {
  const b = hexOrDefault(bg);
  if (b === DEFAULT_TOPBAR_BG) return { bg: b, text: '#222222', icon: '#52525b' };
  const fg = readableTextOn(b);
  return { bg: b, text: fg, icon: fg };
}

export type SettingsErrors = Record<string, string>;

// ---------------------------------------------------------------------------------------------
// Phone numbers (top bar card): digits, spaces and a leading +, 7 to 15 digits.
// ---------------------------------------------------------------------------------------------
export interface PhoneEntry {
  /** As shown on the website, e.g. "+91 89402 62025". */
  display: string;
  /** Digits only, with a leading + if one was typed, e.g. "+918940262025" (for tel: links). */
  tel: string;
}

const PHONE_CHARS = /^\+?[0-9 ]+$/;

/** Cleans and validates a phone number. Returns null with a message when invalid. */
export function parsePhone(input: string): { phone: PhoneEntry | null; error?: string } {
  const display = input.trim().replace(/\s+/g, ' ');
  if (!PHONE_CHARS.test(display)) return { phone: null, error: 'Use digits and spaces only, optionally starting with +, e.g. +91 89402 62025.' };
  const digits = display.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return { phone: null, error: `Enter 7 to 15 digits (this has ${digits.length}).` };
  return { phone: { display, tel: `${display.startsWith('+') ? '+' : ''}${digits}` } };
}

export interface TopBarInput {
  topbar_bg: string;
  /** Present only when the request edits the numbers too. */
  phones?: { primary: PhoneEntry; secondary: PhoneEntry | null };
}

/**
 * Validates the admin editor's JSON: { topbar_bg, phone_primary?, phone_secondary? }.
 * The numbers are optional in the request (older clients send only the colour); when
 * phone_primary is sent it is required, and phone_secondary may be empty.
 */
export function parseSiteSettingsInput(input: unknown): { data: SiteSettings; phones?: TopBarInput['phones']; errors: SettingsErrors } {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const errors: SettingsErrors = {};
  const raw = typeof i.topbar_bg === 'string' ? i.topbar_bg.trim() : '';
  if (!HEX.test(raw)) errors.topbar_bg = 'Enter a colour as #RRGGBB, e.g. #ffffff.';

  let phones: TopBarInput['phones'];
  if ('phone_primary' in i) {
    const p1 = typeof i.phone_primary === 'string' ? i.phone_primary : '';
    const p2 = typeof i.phone_secondary === 'string' ? i.phone_secondary : '';
    let primary: PhoneEntry | null = null;
    let secondary: PhoneEntry | null = null;
    if (!p1.trim()) errors.phone_primary = 'Enter the primary phone number.';
    else {
      const r = parsePhone(p1);
      if (r.error) errors.phone_primary = r.error;
      primary = r.phone;
    }
    if (p2.trim()) {
      const r = parsePhone(p2);
      if (r.error) errors.phone_secondary = r.error;
      secondary = r.phone;
    }
    if (primary) phones = { primary, secondary };
  }
  return { data: { topbar_bg: hexOrDefault(raw) }, ...(phones ? { phones } : {}), errors };
}

/**
 * The new contact_info.phones list: entries 1 and 2 replaced (keeping any other keys on them),
 * later entries kept. An empty additional number removes entry 2.
 */
export function mergeTopBarPhones(current: unknown, next: NonNullable<TopBarInput['phones']>): Record<string, unknown>[] {
  const list = Array.isArray(current) ? (current.filter((p) => p && typeof p === 'object') as Record<string, unknown>[]) : [];
  const out: Record<string, unknown>[] = [{ ...(list[0] ?? {}), ...next.primary }];
  if (next.secondary) out.push({ ...(list[1] ?? {}), ...next.secondary });
  return [...out, ...list.slice(2)];
}
