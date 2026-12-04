import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { parseHeroInput } from '@/lib/hero';

export const dynamic = 'force-dynamic';

/** Saves the Home hero (admin only). Body: JSON HeroSection. Validated here, again by DB constraints. */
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

  const { error } = await admin.db.from('hero_section').upsert({ id: 1, ...data });
  if (error) {
    console.error('[admin] hero save failed:', error.message);
    return json({ ok: false, message: 'The hero could not be saved. Please try again.' }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/home');
  return json({ ok: true, message: 'Saved. The website is updated.', hero: data });
}
