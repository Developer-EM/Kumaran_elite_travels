import { htmlPage } from '@/lib/http/html-response';
import { renderGallery } from '@/views/pages/gallery';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderGallery);
}
