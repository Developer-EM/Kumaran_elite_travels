import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Turns "Featured" on or off for one gallery photo (admin only): the star in the Gallery list.
 * Body: JSON { id: uuid, featured: boolean }. Featured = gallery_items.show_in_home_carousel, the
 * flag the Home gallery shows (published photos only). The /gallery page is not affected.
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
  const { id, featured } = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id) || typeof featured !== 'boolean') {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }

  const { data, error } = await admin.db.from('gallery_items').update({ show_in_home_carousel: featured }).eq('id', id).select('id, show_in_home_carousel');
  if (error) {
    console.error('[admin] gallery featured save failed:', error.message);
    return json({ ok: false, message: 'The change could not be saved. Please try again.' }, 500);
  }
  if (!data?.length) return json({ ok: false, message: 'This photo no longer exists.' }, 404);

  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/gallery', 'layout');
  return json({ ok: true, featured: data[0].show_in_home_carousel === true, message: featured ? 'Featured on the Home page.' : 'Removed from the Home page.' });
}
