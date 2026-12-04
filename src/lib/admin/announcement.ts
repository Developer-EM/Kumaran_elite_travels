import { parseForm, type FieldErrors, type FormLike } from './fields';
import { ANNOUNCEMENT_FIELDS } from './schema';
import { contrastRatio } from '../hero';

export const MIN_CONTRAST = 4.5;

/** Parses and validates the announcement form (server). Same rules for saving and previewing. */
export function parseAnnouncement(form: FormLike): { data: Record<string, unknown>; errors: FieldErrors } {
  const { data, errors } = parseForm(ANNOUNCEMENT_FIELDS, form);
  if (data.is_active === true && !String(data.text ?? '').trim()) errors.text = 'Write a message, or switch the bar off.';
  if (data.starts_at && data.ends_at && String(data.starts_at) >= String(data.ends_at)) errors.ends_at = 'Must be after the start time.';
  if (data.link_text && !data.link_url) errors.link_url = 'Add the link, or clear the link text.';
  if (!errors.bg_color && !errors.text_color) {
    const ratio = contrastRatio(String(data.bg_color), String(data.text_color));
    if (ratio < MIN_CONTRAST)
      errors.text_color = `Hard to read: contrast is ${ratio.toFixed(1)} : 1 (needs at least ${MIN_CONTRAST} : 1). Pick a lighter or darker colour.`;
  }
  return { data, errors };
}
