import { htmlPage } from '@/lib/http/html-response';
import { renderServices } from '@/views/pages/services';

// Cached HTML: rebuilt as soon as the admin saves (CONTENT_TAG), and at least hourly.
export const dynamic = 'force-static';
export const revalidate = 3600;

export function GET() {
  return htmlPage(renderServices, 200, 'services');
}
