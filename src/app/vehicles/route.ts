import { htmlPage } from '@/lib/http/html-response';
import { renderVehicles } from '@/views/pages/vehicles';

export const dynamic = 'force-dynamic';

export function GET() {
  return htmlPage(renderVehicles);
}
