import { htmlPage } from '@/lib/http/html-response';
import { renderBooking } from '@/views/pages/booking';

// Cached HTML: rebuilt as soon as the admin saves (CONTENT_TAG), and at least hourly. The service
// in ?service= is pre-selected in the browser (public/js/booking.js), so one cached page serves all.
export const dynamic = 'force-static';
export const revalidate = 3600;

export function GET() {
  return htmlPage(renderBooking, 200, 'booking');
}
