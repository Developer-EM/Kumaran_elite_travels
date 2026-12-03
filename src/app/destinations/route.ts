import { htmlPage } from '@/lib/http/html-response';
import { renderDestinations } from '@/views/pages/destinations';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderDestinations);
}
