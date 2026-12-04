import { json, requireAdminApi } from '@/lib/admin/api';
import { getSiteContent, withHeroSizes } from '@/lib/content';
import { normalizeHero } from '@/lib/hero';
import { renderHome } from '@/views/pages/home';

export const dynamic = 'force-dynamic';

/**
 * Live preview of the Home page with unsaved hero values (admin only, nothing is stored).
 * Body: form data with "hero_json". Rendered by the public template, so the preview is exact;
 * without an image it shows the fallback image, as the site would.
 */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  let hero;
  try {
    const form = await request.formData();
    hero = await withHeroSizes(normalizeHero(JSON.parse(String(form.get('hero_json') ?? '{}'))));
  } catch {
    return json({ ok: false, message: 'Invalid preview request.' }, 400);
  }
  const content = await getSiteContent();
  return new Response(renderHome({ ...content, hero }), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
