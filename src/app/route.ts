import { htmlPage } from '@/lib/http/html-response';
import { renderHome } from '@/views/pages/home';

// Cached HTML: rebuilt as soon as the admin saves (CONTENT_TAG), and at least hourly.
export const dynamic = 'force-static';
export const revalidate = 3600;

export function GET() {
  return htmlPage(renderHome);
}
