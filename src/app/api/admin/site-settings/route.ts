import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { mergeTopBarPhones, normalizeSiteSettings, parseSiteSettingsInput } from '@/lib/site-settings';

export const dynamic = 'force-dynamic';

/**
 * Saves the top bar settings (admin only). Body: JSON
 *   { topbar_bg: "#rrggbb", phone_primary?: string, phone_secondary?: string }
 * The colour is stored in the page_content document "site_settings" (other keys in that document
 * are kept). The phone numbers are the first two entries of contact_info.phones — the same list
 * the footer and the Contact page use — so they are written there (later entries are kept).
 */
export async function PUT(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }
  const { data, phones, errors } = parseSiteSettingsInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  if (phones) {
    const { data: info, error: infoError } = await admin.db.from('contact_info').select('phones').eq('id', 1).maybeSingle();
    if (infoError || !info) {
      console.error('[admin] contact info read failed:', infoError?.message ?? 'no row');
      return json({ ok: false, message: 'The phone numbers could not be loaded. Please try again.' }, 500);
    }
    const { error: phoneError } = await admin.db
      .from('contact_info')
      .update({ phones: mergeTopBarPhones(info.phones, phones) })
      .eq('id', 1);
    if (phoneError) {
      console.error('[admin] phone numbers save failed:', phoneError.message);
      return json({ ok: false, message: 'The phone numbers could not be saved. Please try again.' }, 500);
    }
  }

  const { data: row, error: readError } = await admin.db.from('page_content').select('data').eq('key', 'site_settings').maybeSingle();
  if (readError) {
    console.error('[admin] site settings read failed:', readError.message);
    return json({ ok: false, message: 'The settings could not be loaded. Please try again.' }, 500);
  }
  const doc = { ...((row?.data as Record<string, unknown> | null) ?? {}), ...data };
  const { error } = await admin.db.from('page_content').upsert({ key: 'site_settings', data: doc });
  if (error) {
    console.error('[admin] site settings save failed:', error.message);
    // The numbers (if sent) are already saved: make sure the website shows them.
    if (phones) revalidateTag(CONTENT_TAG);
    return json({ ok: false, message: 'The colour could not be saved. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/contact');
  return json({ ok: true, message: 'Saved. The top bar on the website is updated.', settings: normalizeSiteSettings(doc) });
}
