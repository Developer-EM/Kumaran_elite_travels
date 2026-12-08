import { getSiteContent } from '@/lib/content';
import { htmlPage } from '@/lib/http/html-response';
import { findPackage, renderPackageDetail } from '@/views/pages/package-detail';

export const dynamic = 'force-dynamic';

/** Slugs as the database allows them (supabase/migrations: packages.slug check). */
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The site's 404 page (Next.js' built-in one, as for any unknown address) with a 404 status.
 * A route handler cannot render it itself, so it is fetched from this server; if that fails,
 * a plain 404 is returned.
 */
async function notFoundPage(request: Request): Promise<Response> {
  try {
    const res = await fetch(new URL('/_not-found', request.url), { headers: { accept: 'text/html' }, cache: 'no-store', redirect: 'manual' });
    if (res.status === 404 && (res.headers.get('content-type') ?? '').includes('text/html')) {
      return new Response(await res.text(), { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
  } catch {
    // fall through
  }
  return new Response('This page could not be found.', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

/** GET /packages/<slug> — one tour package (src/views/pages/package-detail.ts). */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return notFoundPage(request);
  const pkg = findPackage(await getSiteContent(), slug);
  if (!pkg) return notFoundPage(request);
  return htmlPage((c) => renderPackageDetail(c, findPackage(c, slug) ?? pkg));
}
