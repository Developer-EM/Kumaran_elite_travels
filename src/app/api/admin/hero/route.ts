import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { parseHeroInput } from '@/lib/hero';

export const dynamic = 'force-dynamic';

/** Saves the Home hero image (admin only). Body: JSON HeroSection. Validated here, again by DB constraints. */
export async function PUT(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }
  const { data, errors } = parseHeroInput(input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { error } = await admin.db.from('hero_section').upsert({ id: 1, media_type: 'image', ...data });
  if (error) {
    console.error('[admin] hero save failed:', error.message);
    const message = error.message.includes('image_mobile_focus')
      ? 'The database needs an update first: run supabase/migrations/20261205000000_single_image_hero.sql in the Supabase SQL Editor.'
      : 'The hero could not be saved. Please try again.';
    return json({ ok: false, message }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/home');
  return json({ ok: true, message: 'Saved. The website is updated.', hero: data });
}
