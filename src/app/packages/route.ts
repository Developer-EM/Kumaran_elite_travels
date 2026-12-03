import { htmlPage } from '@/lib/http/html-response';
import { renderPackages } from '@/views/pages/packages';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderPackages);
}
