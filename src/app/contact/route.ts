import { htmlPage } from '@/lib/http/html-response';
import { renderContact } from '@/views/pages/contact';

// Cached HTML: rebuilt as soon as the admin saves (CONTENT_TAG), and at least hourly.
export const dynamic = 'force-static';
export const revalidate = 3600;

export function GET() {
  return htmlPage(renderContact, 200, 'contact');
}
