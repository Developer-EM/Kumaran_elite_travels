import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { parseAboutBannerInput } from '@/lib/about-banner';

export const dynamic = 'force-dynamic';

/**
 * Saves the About page banner (admin only). Body: JSON AboutBanner. Stored as "banner" inside
 * the "about" page document; the page's other texts are left as they are.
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
  const { data, errors } = parseAboutBannerInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { data: row, error: readError } = await admin.db.from('page_content').select('data').eq('key', 'about').maybeSingle();
  if (readError || !row) {
    console.error('[admin] about banner read failed:', readError?.message ?? 'no "about" document');
    return json({ ok: false, message: 'The About page could not be loaded. Please try again.' }, 500);
  }
  const doc = { ...(row.data as Record<string, unknown>), banner: data };
  const { error } = await admin.db.from('page_content').upsert({ key: 'about', data: doc });
  if (error) {
    console.error('[admin] about banner save failed:', error.message);
    return json({ ok: false, message: 'The banner could not be saved. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/about');
  return json({ ok: true, message: 'Saved. The website is updated.', banner: data });
}
