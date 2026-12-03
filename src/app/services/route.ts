import { htmlPage } from '@/lib/http/html-response';
import { renderServices } from '@/views/pages/services';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderServices);
}
