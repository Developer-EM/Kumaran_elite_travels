/**
 * Page hero texts: the eyebrow label, heading (with its highlighted words), description, buttons and
 * trust items of the 7 main pages' and the Booking page's heroes, edited in the "Page hero" card and stored in page_hero.
 * Pure functions, shared by the public renderers, the admin API (server-side validation) and the
 * admin editor (the same rules in the browser).
 *
 * Stored values override the page's current text; anything missing or empty falls back to it.
 * The current text is the code default below, except About and Contact, whose hero texts were
 * already editable in their page documents (page_content): those stay the fallback for them.
 */

export interface HeroButton {
  label: string;
  href: string;
  show: boolean;
  /** Font Awesome icon after the label (kept from the current buttons; not edited). */
  icon?: string;
}

export interface HeroTrustItem {
  text: string;
  /** Font Awesome icon before the text (kept from the current items; new items get a check mark). */
  icon: string;
}

export interface PageHeroText {
  eyebrow: string;
  heading: string;
  /** The part of the heading shown in the accent colour; ignored when it is not in the heading. */
  highlight: string;
  description: string;
  buttons: HeroButton[];
  trust_enabled: boolean;
  trust: HeroTrustItem[];
}

/** What a page_hero row stores: only the fields that were saved (null columns are left out). */
export type StoredHeroText = Partial<PageHeroText>;

export const MAX_EYEBROW = 60;
export const MAX_HEADING = 120;
export const MAX_DESCRIPTION = 400;
export const MAX_BUTTON_LABEL = 40;
export const MAX_BUTTON_HREF = 300;
export const MAX_TRUST_TEXT = 60;
export const MAX_TRUST_ITEMS = 5;
export const TRUST_ICON = 'fas fa-check-circle';

/** Which of the optional parts a page's hero has today (only those are edited for it). */
export interface HeroTextParts {
  /** Number of buttons the hero can have (0: none today, so none in the editor). */
  buttons: number;
  trust: boolean;
}

/** "Trichy's Trusted Partner for *South India* Journeys" → heading + highlight (the first *…*). */
export function splitStarTitle(title: string): { heading: string; highlight: string } {
  const m = /\*([^*]+)\*/.exec(title);
  return { heading: title.replace(/\*/g, ''), highlight: m ? m[1] : '' };
}

/** Where the highlighted words sit in the heading, or null (empty, or not in the heading). Case-insensitive. */
export function findHighlight(heading: string, highlight: string): { start: number; end: number } | null {
  const h = highlight.trim();
  if (!h) return null;
  const start = heading.toLowerCase().indexOf(h.toLowerCase());
  return start < 0 ? null : { start, end: start + h.length };
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function cleanButtons(v: unknown): HeroButton[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 2).map((b) => {
    const o = (b ?? {}) as Record<string, unknown>;
    const icon = str(o.icon);
    return { label: str(o.label), href: str(o.href), show: o.show !== false, ...(icon ? { icon } : {}) };
  });
}

function cleanTrust(v: unknown): HeroTrustItem[] | undefined {
  if (!Array.isArray(v)) return undefined;
  return v
    .slice(0, MAX_TRUST_ITEMS)
    .map((t) => {
      const o = (t ?? {}) as Record<string, unknown>;
      return { text: str(o.text), icon: str(o.icon) || TRUST_ICON };
    })
    .filter((t) => t.text);
}

/** A stored row (columns, or the editor's JSON) → the text fields it sets. Empty strings count as not set. */
export function normalizeStoredText(row: Record<string, unknown> | null | undefined): StoredHeroText {
  const r = row ?? {};
  const out: StoredHeroText = {};
  for (const k of ['eyebrow', 'heading', 'highlight', 'description'] as const) {
    const v = str(r[k]);
    if (v) out[k] = v;
  }
  const buttons = cleanButtons(r.buttons);
  if (buttons) out.buttons = buttons;
  const trust = cleanTrust(r.trust ?? r.trust_items);
  if (trust) out.trust = trust;
  if (typeof r.trust_enabled === 'boolean') out.trust_enabled = r.trust_enabled;
  return out;
}

/** Stored values over the page's current text. A highlight is kept only with a heading of its own. */
export function mergeHeroText(defaults: PageHeroText, stored: StoredHeroText): PageHeroText {
  const heading = stored.heading ?? defaults.heading;
  return {
    eyebrow: stored.eyebrow ?? defaults.eyebrow,
    heading,
    highlight: stored.heading ? (stored.highlight ?? '') : (stored.highlight ?? defaults.highlight),
    description: stored.description ?? defaults.description,
    buttons: stored.buttons ?? defaults.buttons,
    trust_enabled: stored.trust_enabled ?? defaults.trust_enabled,
    trust: stored.trust ?? defaults.trust,
  };
}

/** An internal path ("/contact", "#fleet") or a full http(s) URL. */
export const isHeroLink = (v: string) => /^\/(?!\/)/.test(v) || /^#/.test(v) || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v);

/**
 * Validates the editor's text fields (server, and the browser before saving). Plain text only:
 * everything is escaped when shown, so typed HTML appears as text. Errors are keyed by field.
 */
export function parseHeroTextInput(input: Record<string, unknown>, parts: HeroTextParts): { data: PageHeroText; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const eyebrow = str(input.eyebrow);
  const heading = str(input.heading);
  const highlight = str(input.highlight);
  const description = str(input.description);
  if (!heading) errors.heading = 'Enter a heading.';
  else if (heading.length > MAX_HEADING) errors.heading = `Keep the heading to ${MAX_HEADING} characters or fewer (now ${heading.length}).`;
  if (eyebrow.length > MAX_EYEBROW) errors.eyebrow = `Keep the label to ${MAX_EYEBROW} characters or fewer (now ${eyebrow.length}).`;
  if (highlight.length > MAX_HEADING) errors.highlight = `Keep the highlighted words to ${MAX_HEADING} characters or fewer.`;
  if (description.length > MAX_DESCRIPTION) errors.description = `Keep the description to ${MAX_DESCRIPTION} characters or fewer (now ${description.length}).`;

  const buttons = (cleanButtons(input.buttons) ?? []).slice(0, parts.buttons);
  buttons.forEach((b, i) => {
    if (b.label.length > MAX_BUTTON_LABEL) errors[`buttons.${i}.label`] = `Keep the label to ${MAX_BUTTON_LABEL} characters or fewer.`;
    if (b.href.length > MAX_BUTTON_HREF) errors[`buttons.${i}.href`] = `Keep the link to ${MAX_BUTTON_HREF} characters or fewer.`;
    if (!b.show) return;
    if (!b.label) errors[`buttons.${i}.label`] = 'Enter the button text, or hide the button.';
    if (!b.href) errors[`buttons.${i}.href`] = 'Enter a link, or hide the button.';
    else if (!errors[`buttons.${i}.href`] && !isHeroLink(b.href)) errors[`buttons.${i}.href`] = 'Use a page path such as /contact, or a full address starting with https://.';
  });

  const rawTrust = Array.isArray(input.trust) ? input.trust : [];
  if (parts.trust && rawTrust.length > MAX_TRUST_ITEMS) errors.trust = `Up to ${MAX_TRUST_ITEMS} items.`;
  const trust: HeroTrustItem[] = [];
  if (parts.trust) {
    rawTrust.slice(0, MAX_TRUST_ITEMS).forEach((t, i) => {
      const o = (t ?? {}) as Record<string, unknown>;
      const text = str(o.text);
      if (!text) errors[`trust.${i}.text`] = 'Enter the text, or remove the item.';
      else if (text.length > MAX_TRUST_TEXT) errors[`trust.${i}.text`] = `Keep it to ${MAX_TRUST_TEXT} characters or fewer.`;
      trust.push({ text, icon: str(o.icon) || TRUST_ICON });
    });
  }
  const trust_enabled = parts.trust ? input.trust_enabled !== false : false;
  return { data: { eyebrow, heading, highlight, description, buttons, trust_enabled, trust }, errors };
}

/** PageHeroText → page_hero columns. Empty texts are stored as null (the page's current text is shown). */
export function heroTextColumns(t: PageHeroText, parts: HeroTextParts) {
  const orNull = (v: string) => (v ? v : null);
  return {
    eyebrow: orNull(t.eyebrow),
    heading: orNull(t.heading),
    highlight: orNull(t.highlight),
    description: orNull(t.description),
    buttons: parts.buttons ? t.buttons.map((b) => ({ label: b.label, href: b.href, show: b.show, ...(b.icon ? { icon: b.icon } : {}) })) : null,
    trust_enabled: parts.trust ? t.trust_enabled : null,
    trust_items: parts.trust ? t.trust.map((x) => ({ text: x.text, icon: x.icon })) : null,
  };
}
