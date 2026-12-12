import { revalidatePath, revalidateTag } from 'next/cache';
import { json, requireAdminApi } from '@/lib/admin/api';
import { PAGE_HERO_PAGES, defaultPageHero, fromPageHeroRow, isPageHeroKey, normalizePageHero, pageHeroRow, pageHeroTag, parsePageHeroInput } from '@/lib/page-hero';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ key: string }> };
const MIGRATION = 'The database needs an update first: run supabase/migrations/20261211000000_page_hero.sql (if not done yet), then 20261212000000_page_hero_text.sql, in the Supabase SQL Editor.';
const BOOKING_MIGRATION = 'The database needs an update before the Booking page hero can be saved: run supabase/migrations/20261213000000_booking_page_hero.sql in the Supabase SQL Editor.';

/** One page's hero (admin only). */
export async function GET(request: Request, { params }: Params) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const { key } = await params;
  if (!isPageHeroKey(key)) return json({ ok: false, message: 'Unknown page.' }, 404);
  const { data, error } = await admin.db.from('page_hero').select('*').eq('page_key', key).maybeSingle();
  if (error) return json({ ok: false, message: 'The page hero could not be loaded.' }, 500);
  return json({ ok: true, hero: data ? normalizePageHero(key, fromPageHeroRow(data)) : defaultPageHero(key) });
}

/** Saves one page's hero, image and texts (admin only). Body: JSON PageHeroInput. Validated here, again by the table's constraints. */
export async function PUT(request: Request, { params }: Params) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const { key } = await params;
  if (!isPageHeroKey(key)) return json({ ok: false, message: 'Unknown page.' }, 404);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }
  const { data, errors } = parsePageHeroInput(key, input);
  if (Object.keys(errors).length) return json({ ok: false, message: 'Please fix the highlighted fields.', errors }, 400);

  const { error } = await admin.db.from('page_hero').upsert(pageHeroRow(key, data));
  if (error) {
    console.error(`[admin] page hero "${key}" save failed:`, error.message);
    // The Booking page's row is allowed only after its migration (the page_key check).
    if (/page_key_check/i.test(error.message)) return json({ ok: false, message: BOOKING_MIGRATION }, 500);
    const missing = /page_hero|does not exist|schema cache/i.test(error.message);
    return json({ ok: false, message: missing ? MIGRATION : 'The hero could not be saved. Please try again.' }, 500);
  }
  // This page only: its hero's cache entry and its cached HTML.
  revalidateTag(pageHeroTag(key));
  revalidatePath(PAGE_HERO_PAGES[key].publicPath);
  return json({ ok: true, message: 'Saved. The website is updated.', hero: data });
}
