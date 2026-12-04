/**
 * Schema-driven admin forms.
 *
 * A field list describes one form: how to render each input (client) and how to parse and
 * validate the submitted FormData (server). The definitions are plain data so they can be passed
 * to client components. `name` is a dotted path, so the same engine edits flat table rows
 * ("title") and nested JSON documents in page_content ("hero.actions.0").
 *
 * Validation runs on the server only (parseForm); the browser checks are a convenience.
 */

interface Base {
  name: string;
  label: string;
  help?: string;
  required?: boolean;
}

export type Field =
  | (Base & { kind: 'text' | 'textarea'; max?: number; rows?: number; nullable?: boolean; pattern?: string; patternMessage?: string })
  | (Base & { kind: 'url'; nullable?: boolean; hosts?: string[] })
  | (Base & { kind: 'image'; nullable?: boolean })
  | (Base & { kind: 'email' })
  | (Base & { kind: 'number'; min?: number; max?: number; integer?: boolean; nullable?: boolean })
  | (Base & { kind: 'checkbox' })
  | (Base & { kind: 'select'; options: Option[]; nullable?: boolean })
  | (Base & { kind: 'tags'; options: Option[] })
  | (Base & { kind: 'lines'; max?: number; urls?: boolean })
  | (Base & { kind: 'pipe'; keys: PipeKey[] })
  | (Base & { kind: 'cta' })
  | (Base & { kind: 'datetime' })
  | (Base & { kind: 'color' })
  | { kind: 'section'; label: string; help?: string; name?: undefined };

export interface Option {
  value: string;
  label: string;
}

/** One column of a "pipe" list: each line is `a | b | c`. */
export interface PipeKey {
  key: string;
  label: string;
  optional?: boolean;
  number?: boolean;
  options?: string[];
  pattern?: string;
  patternMessage?: string;
}

export type FormValues = Record<string, string | boolean>;
export type FieldErrors = Record<string, string>;

const URL_OK = /^(https?:\/\/|mailto:|tel:|\/|#|\?)/i;
const IMAGE_OK = /^(https:\/\/|\/)/i;
const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_OK = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_MAX = 500;
const TEXTAREA_MAX = 10_000;

// ---------------------------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------------------------
export function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((cur, key) => (cur == null ? undefined : (cur as Record<string, unknown>)[key]), obj);
}

export function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.');
  let cur: Record<string, unknown> = obj;
  keys.slice(0, -1).forEach((key, i) => {
    const nextIsIndex = /^\d+$/.test(keys[i + 1]);
    if (cur[key] == null || typeof cur[key] !== 'object') cur[key] = nextIsIndex ? [] : {};
    cur = cur[key] as Record<string, unknown>;
  });
  cur[keys[keys.length - 1]] = value;
}

// ---------------------------------------------------------------------------------------------
// Record → form values (for rendering)
// ---------------------------------------------------------------------------------------------
const IST_OFFSET_MS = 5.5 * 3600_000;

/** ISO timestamp → "YYYY-MM-DDTHH:mm" in India Standard Time (the business's time zone). */
export function isoToIstInput(iso: unknown): string {
  if (typeof iso !== 'string' || !iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** "YYYY-MM-DDTHH:mm" entered as India Standard Time → ISO timestamp. */
export function istInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = Date.parse(`${value}:00+05:30`);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function pipeLine(item: unknown, keys: PipeKey[]): string {
  const obj = (item ?? {}) as Record<string, unknown>;
  const parts = keys.map((k) => (obj[k.key] == null ? '' : String(obj[k.key])));
  while (parts.length > 1 && parts[parts.length - 1] === '' && keys[parts.length - 1].optional) parts.pop();
  return parts.join(' | ');
}

export function toFormValues(fields: Field[], record: unknown): FormValues {
  const values: FormValues = {};
  for (const f of fields) {
    if (f.kind === 'section') continue;
    const v = getPath(record, f.name);
    switch (f.kind) {
      case 'checkbox':
        values[f.name] = v === true;
        break;
      case 'tags':
      case 'lines':
        values[f.name] = Array.isArray(v) ? v.map(String).join('\n') : '';
        break;
      case 'pipe':
        values[f.name] = Array.isArray(v) ? v.map((item) => pipeLine(item, f.keys)).join('\n') : '';
        break;
      case 'cta': {
        const c = (v ?? {}) as { label?: string; href?: string; icon?: string; enquire?: { service?: string; message?: string } };
        values[`${f.name}.label`] = c.label ?? '';
        values[`${f.name}.href`] = c.href ?? '';
        values[`${f.name}.icon`] = c.icon ?? '';
        values[`${f.name}.enquire_service`] = c.enquire?.service ?? '';
        values[`${f.name}.enquire_message`] = c.enquire?.message ?? '';
        break;
      }
      case 'datetime':
        values[f.name] = isoToIstInput(v);
        break;
      default:
        values[f.name] = v == null ? '' : String(v);
    }
  }
  return values;
}

// ---------------------------------------------------------------------------------------------
// FormData → validated record (server)
// ---------------------------------------------------------------------------------------------
export interface FormLike {
  get(name: string): unknown;
  getAll(name: string): unknown[];
}

function str(form: FormLike, name: string): string {
  const v = form.get(name);
  return typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '';
}

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export interface ParseResult {
  data: Record<string, unknown>;
  errors: FieldErrors;
}

export function parseForm(fields: Field[], form: FormLike): ParseResult {
  const data: Record<string, unknown> = {};
  const errors: FieldErrors = {};
  const set = (name: string, value: unknown) => setPath(data, name, value);

  for (const f of fields) {
    if (f.kind === 'section') continue;
    const raw = str(form, f.name);
    const fail = (msg: string) => {
      errors[f.name] = msg;
    };

    switch (f.kind) {
      case 'text':
      case 'textarea': {
        const max = f.max ?? (f.kind === 'textarea' ? TEXTAREA_MAX : DEFAULT_MAX);
        if (f.required && !raw) fail('Required.');
        else if (raw.length > max) fail(`At most ${max} characters.`);
        else if (raw && f.pattern && !new RegExp(f.pattern).test(raw)) fail(f.patternMessage ?? 'Invalid format.');
        set(f.name, raw === '' && f.nullable ? null : raw);
        break;
      }
      case 'url':
      case 'image': {
        const ok = f.kind === 'image' ? IMAGE_OK : URL_OK;
        if (f.required && !raw) fail('Required.');
        else if (raw && !ok.test(raw))
          fail(f.kind === 'image' ? 'Use an uploaded image or a path starting with / or https://.' : 'Use a path starting with / or #, or a full https:// link.');
        else if (raw.length > 2000) fail('Too long.');
        else if (raw && f.kind === 'url' && f.hosts) {
          let host = '';
          try {
            host = new URL(raw).host;
          } catch {
            /* handled below */
          }
          if (!raw.startsWith('https://') || !f.hosts.includes(host)) fail(`Must be an https:// link on ${f.hosts.join(' or ')}.`);
        }
        set(f.name, raw === '' && f.nullable ? null : raw);
        break;
      }
      case 'email':
        if (f.required && !raw) fail('Required.');
        else if (raw && (!EMAIL_OK.test(raw) || raw.length > 254)) fail('Enter a valid email address.');
        set(f.name, raw);
        break;
      case 'number': {
        if (raw === '') {
          if (f.required || !f.nullable) fail('Enter a number.');
          set(f.name, null);
          break;
        }
        const n = Number(raw);
        if (!Number.isFinite(n)) fail('Enter a number.');
        else if (f.integer && !Number.isInteger(n)) fail('Enter a whole number.');
        else if (f.min !== undefined && n < f.min) fail(`Must be at least ${f.min}.`);
        else if (f.max !== undefined && n > f.max) fail(`Must be at most ${f.max}.`);
        set(f.name, n);
        break;
      }
      case 'checkbox':
        set(f.name, form.get(f.name) === 'on' || form.get(f.name) === 'true');
        break;
      case 'select': {
        const allowed = f.options.map((o) => o.value);
        if (raw === '' && f.nullable && !f.required) set(f.name, null);
        else if (!allowed.includes(raw)) {
          fail('Choose one of the options.');
          set(f.name, null);
        } else set(f.name, raw);
        break;
      }
      case 'tags': {
        const allowed = f.options.map((o) => o.value);
        const picked = form.getAll(f.name).filter((v): v is string => typeof v === 'string');
        if (picked.some((v) => !allowed.includes(v))) fail('Unknown option.');
        if (f.required && picked.length === 0) fail('Choose at least one.');
        // Keep the stored order (sent back as "<name>.order"); newly ticked options go last.
        const order = str(form, `${f.name}.order`).split('\n');
        const rank = (v: string) => (order.includes(v) ? order.indexOf(v) : order.length + allowed.indexOf(v));
        set(f.name, allowed.filter((v) => picked.includes(v)).sort((a, b) => rank(a) - rank(b)));
        break;
      }
      case 'lines': {
        const items = lines(raw);
        if (f.required && items.length === 0) fail('Add at least one line.');
        else if (items.some((l) => l.length > (f.max ?? DEFAULT_MAX))) fail(`Each line: at most ${f.max ?? DEFAULT_MAX} characters.`);
        else if (f.urls && items.some((l) => !IMAGE_OK.test(l))) fail('Each line must be a path starting with / or an https:// link.');
        set(f.name, items);
        break;
      }
      case 'pipe': {
        const items: Record<string, unknown>[] = [];
        lines(raw).forEach((line, i) => {
          const parts = line.split('|').map((p) => p.trim());
          // Extra "|" characters belong to the last column.
          if (parts.length > f.keys.length) parts.splice(f.keys.length - 1, parts.length, parts.slice(f.keys.length - 1).join(' | '));
          const item: Record<string, unknown> = {};
          f.keys.forEach((k, idx) => {
            const value = parts[idx] ?? '';
            if (!value) {
              if (!k.optional) fail(`Line ${i + 1}: "${k.label}" is missing.`);
              return;
            }
            if (value.length > TEXTAREA_MAX) fail(`Line ${i + 1}: too long.`);
            if (k.options && !k.options.includes(value)) fail(`Line ${i + 1}: "${k.label}" must be one of ${k.options.join(', ')}.`);
            if (k.pattern && !new RegExp(k.pattern).test(value)) fail(`Line ${i + 1}: ${k.patternMessage ?? `"${k.label}" has an invalid format.`}`);
            if (k.number) {
              const n = Number(value);
              if (!Number.isFinite(n)) fail(`Line ${i + 1}: "${k.label}" must be a number.`);
              item[k.key] = n;
            } else item[k.key] = value;
          });
          items.push(item);
        });
        if (f.required && items.length === 0) fail('Add at least one line.');
        set(f.name, items);
        break;
      }
      case 'cta': {
        const label = str(form, `${f.name}.label`);
        const href = str(form, `${f.name}.href`);
        const icon = str(form, `${f.name}.icon`);
        const service = str(form, `${f.name}.enquire_service`);
        const message = str(form, `${f.name}.enquire_message`);
        if (!label) {
          if (f.required) fail('Button text is required.');
          set(f.name, null);
          break;
        }
        if (href && !URL_OK.test(href)) fail('Link must start with / or #, or be a full https:// link.');
        if (!href && !service) fail('Give the button a link, or an enquiry service to open the enquiry form.');
        if ([label, href, icon, service].some((v) => v.length > DEFAULT_MAX) || message.length > 2000) fail('Too long.');
        if (icon && !/^[a-z0-9 -]+$/i.test(icon)) fail('Icon must be Font Awesome classes, e.g. "fas fa-arrow-right".');
        const cta: Record<string, unknown> = { label };
        if (href) cta.href = href;
        else cta.enquire = message ? { service, message } : { service };
        if (icon) cta.icon = icon;
        set(f.name, cta);
        break;
      }
      case 'color':
        if (!COLOR_OK.test(raw)) fail('Choose a colour (#rrggbb).');
        set(f.name, raw.toLowerCase());
        break;
      case 'datetime': {
        if (!raw) {
          set(f.name, null);
          break;
        }
        const iso = istInputToIso(raw);
        if (!iso) fail('Invalid date/time.');
        set(f.name, iso);
        break;
      }
    }
  }
  return { data, errors };
}

/** The raw submitted values, so a form that failed validation re-renders with the user's input. */
export function submittedValues(fields: Field[], form: FormLike): FormValues {
  const values: FormValues = {};
  const s = (name: string) => {
    const v = form.get(name);
    return typeof v === 'string' ? v : '';
  };
  for (const f of fields) {
    if (f.kind === 'section') continue;
    if (f.kind === 'checkbox') values[f.name] = form.get(f.name) === 'on';
    else if (f.kind === 'tags') values[f.name] = form.getAll(f.name).filter((v) => typeof v === 'string').join('\n');
    else if (f.kind === 'cta') for (const sub of ['label', 'href', 'icon', 'enquire_service', 'enquire_message']) values[`${f.name}.${sub}`] = s(`${f.name}.${sub}`);
    else values[f.name] = s(f.name);
  }
  return values;
}

/**
 * Writes each field's parsed value into a copy of an existing JSON document (page_content),
 * so keys the form does not edit are kept as they are.
 */
export function applyFields(base: unknown, fields: Field[], parsed: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone((base ?? {}) as Record<string, unknown>);
  for (const f of fields) if (f.kind !== 'section') setPath(out, f.name, getPath(parsed, f.name));
  return out;
}
