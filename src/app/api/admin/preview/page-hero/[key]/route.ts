import { json, requireAdminApi } from '@/lib/admin/api';
import { getSiteContent, withBannerSizes } from '@/lib/content';
import { isPageHeroKey, normalizePageHero } from '@/lib/page-hero';
import { PAGE_HERO_RENDERERS } from '@/views/page-hero-renderers';
import { withEnquiryContent } from '@/views/enquiry';

export const dynamic = 'force-dynamic';

/**
 * Live preview of one of the 7 pages with unsaved hero values (admin only, nothing is stored).
 * Body: form data with "hero_json". Rendered by the public template, so the preview is exact;
 * without an image it shows the page's current image, as the site would.
 */
export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  const { key } = await params;
  if (!isPageHeroKey(key)) return json({ ok: false, message: 'Unknown page.' }, 404);
  let hero;
  try {
    const form = await request.formData();
    const raw = JSON.parse(String(form.get('hero_json') ?? '{}')) as Record<string, unknown>;
    hero = await withBannerSizes(normalizePageHero(key, raw));
  } catch {
    return json({ ok: false, message: 'Invalid preview request.' }, 400);
  }
  const content = { ...(await getSiteContent()), pageHeroes: { [key]: hero } };
  return new Response(
    withEnquiryContent(content, () => PAGE_HERO_RENDERERS[key](content)),
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } },
  );
}
