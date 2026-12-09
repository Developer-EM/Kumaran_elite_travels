import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { MEDIA_BUCKET } from '@/lib/admin/media';
import { parseBulkItem } from '@/lib/gallery-bulk';

export const dynamic = 'force-dynamic';

/**
 * Gallery bulk upload, step 2 (admin only): creates ONE gallery item for a photo that step 1
 * (/api/admin/gallery-bulk/upload) has stored. Body: JSON { image, title, category, sort_order,
 * is_published, show_in_home_carousel } — all type-checked; the image must be an upload in this
 * project's media bucket. Repeating the request for the same image returns the existing item
 * instead of adding a second one, so a retry never creates duplicates.
 */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, error: 'Invalid request.' }, 400);
  }
  const prefix = admin.db.storage.from(MEDIA_BUCKET).getPublicUrl('uploads/').data.publicUrl;
  const { data, error } = parseBulkItem(input, prefix);
  if (!data) return json({ ok: false, error }, 400);

  const existing = await admin.db.from('gallery_items').select('id').eq('image', data.image).limit(1).maybeSingle();
  if (existing.error) {
    console.error('[admin] gallery bulk read failed:', existing.error.message);
    return json({ ok: false, error: 'The photo could not be added. Please try again.' }, 500);
  }
  if (existing.data) return json({ ok: true, id: existing.data.id, existed: true });

  const { data: created, error: insertError } = await admin.db.from('gallery_items').insert({ ...data, caption: '' }).select('id').single();
  if (insertError) {
    console.error('[admin] gallery bulk insert failed:', insertError.message);
    return json({ ok: false, error: 'The photo could not be added. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/gallery', 'layout');
  return json({ ok: true, id: created.id });
}
