import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { normalizeHomeSections, parseHomeSectionsInput } from '@/lib/home-sections';

export const dynamic = 'force-dynamic';

/**
 * Saves home page section settings (admin only): the Gallery background and/or the Google
 * review link. Body: JSON with either or both keys. Stored in the page_content document
 * "home_sections"; keys not sent are left as they are.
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
  const { data, errors } = parseHomeSectionsInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { data: row, error: readError } = await admin.db.from('page_content').select('data').eq('key', 'home_sections').maybeSingle();
  if (readError) {
    console.error('[admin] home sections read failed:', readError.message);
    return json({ ok: false, message: 'The settings could not be loaded. Please try again.' }, 500);
  }
  const doc = { ...((row?.data as Record<string, unknown> | null) ?? {}), ...data };
  const { error } = await admin.db.from('page_content').upsert({ key: 'home_sections', data: doc });
  if (error) {
    console.error('[admin] home sections save failed:', error.message);
    return json({ ok: false, message: 'The settings could not be saved. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/home');
  return json({ ok: true, message: 'Saved. The website is updated.', settings: normalizeHomeSections(doc) });
}
