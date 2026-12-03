/**
 * Minimal, XSS-safe HTML templating for the preserved public pages.
 *
 * Why not JSX: JSX drops whitespace between elements written on separate lines, which changes
 * inline layout and would break pixel-parity with the approved pages. Tagged templates emit
 * the markup exactly as written.
 *
 * Every interpolated value is HTML-escaped unless it is a SafeHtml produced by `html` or `raw`.
 * Arrays are joined with "\n" (the original markup always separates sibling blocks by newlines).
 */
export class SafeHtml {
  constructor(public readonly value: string) {}
  toString(): string {
    return this.value;
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(render).join('\n');
  return escapeHtml(value);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings.raw[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings.raw[i + 1];
  return new SafeHtml(out);
}

/** Trusted markup only (never user input). */
export function raw(markup: string): SafeHtml {
  return new SafeHtml(markup);
}

/**
 * Admin-editable headings: escapes the text, then `*word*` → gold accent span and newline → <br>.
 */
export function richTitle(text: string, accentClass = 'gold-accent'): SafeHtml {
  const escaped = escapeHtml(text)
    .replace(/\*([^*]+)\*/g, `<span class="${accentClass}">$1</span>`)
    .replace(/\r?\n/g, '<br>');
  return new SafeHtml(escaped);
}

/** Only allow safe URL schemes in href/src coming from the CMS. */
export function safeUrl(url: string | null | undefined): string {
  const value = (url ?? '').trim();
  if (value === '') return '#';
  if (/^(https?:|mailto:|tel:)/i.test(value) || value.startsWith('/') || value.startsWith('#') || value.startsWith('?')) {
    return value;
  }
  return '#';
}

/** JSON for <script type="application/json">: escapes "<" so content can never close the tag. */
export function jsonScript(data: unknown): SafeHtml {
  return new SafeHtml(JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' '));
}
