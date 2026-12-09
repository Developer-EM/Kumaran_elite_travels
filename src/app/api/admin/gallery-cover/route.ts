import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { normalizeGalleryCover, parseGalleryCoverInput } from '@/lib/gallery-cover';

export const dynamic = 'force-dynamic';

/**
 * Saves the Gallery page cover image (admin only). Body: JSON { gallery_cover_image: url | null,
 * gallery_cover_alt }. null = no cover (the page as before). Stored in the page_content document
 * "site_settings"; its other keys (the top bar colour) are kept. The image itself is uploaded
 * first through /api/admin/upload (type and size checked there).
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
  const { data, errors } = parseGalleryCoverInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { data: row, error: readError } = await admin.db.from('page_content').select('data').eq('key', 'site_settings').maybeSingle();
  if (readError) {
    console.error('[admin] gallery cover read failed:', readError.message);
    return json({ ok: false, message: 'The settings could not be loaded. Please try again.' }, 500);
  }
  const doc = { ...((row?.data as Record<string, unknown> | null) ?? {}), ...data };
  const { error } = await admin.db.from('page_content').upsert({ key: 'site_settings', data: doc });
  if (error) {
    console.error('[admin] gallery cover save failed:', error.message);
    return json({ ok: false, message: 'The cover image could not be saved. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/gallery');
  return json({ ok: true, message: 'Saved. The website is updated.', cover: normalizeGalleryCover(doc) });
}
