import { htmlPage } from '@/lib/http/html-response';
import { renderContact } from '@/views/pages/contact';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderContact);
}
