import 'server-only';
import type { SiteContent } from '@/content/types';
import { getSiteContent } from '@/lib/content';
import { withEnquiryContent } from '@/views/enquiry';

/** Renders a public page from site content and returns it as an HTML response. */
export async function htmlPage(render: (content: SiteContent) => string, status = 200): Promise<Response> {
  const content = await getSiteContent();
  // The enquiry popup lists the fleet, packages and destinations from the same content.
  return new Response(withEnquiryContent(content, () => render(content)), {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}
