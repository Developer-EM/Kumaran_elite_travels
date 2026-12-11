import { htmlPage } from '@/lib/http/html-response';
import { renderVehicles } from '@/views/pages/vehicles';

// Cached HTML: rebuilt as soon as the admin saves (CONTENT_TAG), and at least hourly.
export const dynamic = 'force-static';
export const revalidate = 3600;

export function GET() {
  return htmlPage(renderVehicles, 200, 'vehicles');
}
