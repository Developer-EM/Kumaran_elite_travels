import { htmlPage } from '@/lib/http/html-response';
import { renderAbout } from '@/views/pages/about';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderAbout);
}
