import { json, requireAdminApi } from '@/lib/admin/api';
import { parseAnnouncement } from '@/lib/admin/announcement';
import { getSiteContent } from '@/lib/content';
import { normalizeAnnouncement } from '@/lib/hero';
import { renderHome } from '@/views/pages/home';

export const dynamic = 'force-dynamic';

/** Live preview of the Home page with unsaved announcement values (admin only, nothing is stored). */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, message: 'Invalid preview request.' }, 400);
  }
  const { data } = parseAnnouncement(form);
  const content = await getSiteContent();
  return new Response(renderHome({ ...content, announcement: normalizeAnnouncement(data) }), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}
