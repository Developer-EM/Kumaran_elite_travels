import { htmlPage } from '@/lib/http/html-response';
import { renderHome } from '@/views/pages/home';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderHome);
}
