import { getAdmin } from '@/lib/admin/auth';
import { HERO_FIELDS } from '@/lib/admin/schema';
import { parseForm } from '@/lib/admin/fields';
import { getSiteContent } from '@/lib/content';
import { renderHome } from '@/views/pages/home';
import type { HeroSection } from '@/content/types';

export const dynamic = 'force-dynamic';

/**
 * Live preview of the home page with unsaved hero values. Admin-only, read-only (nothing is
 * stored). Rendered by the same template as the public page, so the preview is exact.
 */
export async function POST(request: Request) {
  if (!(await getAdmin())) return new Response('Unauthorized', { status: 401 });
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return new Response('Forbidden', { status: 403 });

  const { data } = parseForm(HERO_FIELDS, await request.formData());
  const content = await getSiteContent();
  const hero = { ...content.hero, ...data } as HeroSection;
  // Drop half-typed slide lines so the preview never shows broken images.
  hero.slides = (hero.slides ?? []).filter((s) => s && typeof s.image === 'string' && /^(https:\/\/|\/)/.test(s.image));
  return new Response(renderHome({ ...content, hero }), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
