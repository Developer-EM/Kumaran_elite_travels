import 'server-only';
import type { SiteContent } from '@/content/types';
import { getSiteContent } from '@/lib/content';

/** Renders a public page from site content and returns it as an HTML response. */
export async function htmlPage(render: (content: SiteContent) => string, status = 200): Promise<Response> {
  const content = await getSiteContent();
  return new Response(render(content), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
