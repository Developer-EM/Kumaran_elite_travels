import { json, requireAdminApi } from '@/lib/admin/api';
import { MAX_DELETE_IDS, parseDeleteIds } from '@/lib/admin/enquiries';

export const dynamic = 'force-dynamic';

/** 100 uuids in JSON are under 4 KB. */
const MAX_BODY_BYTES = 16_000;

/**
 * DELETE /api/admin/enquiries — deletes several enquiries for good (admin only; the checkboxes in
 * /admin/enquiries). Body: JSON { ids: uuid[] }, 1 to 100 ids. Only rows of public.enquiries are
 * touched; the delete runs as the signed-in admin, so the "admin delete" RLS policy applies too.
 *   200 { ok: true, deleted: n, ids }   the ids actually deleted (ones already gone are left out)
 *   400 { ok: false, message }          no ids, more than 100, or an invalid id
 *   401 / 403                           not signed in / sent from another site
 *   404 { ok: false, message }          none of them exists any more
 *   500 { ok: false, message }          the database refused
 */
export async function DELETE(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ ok: false, message: `At most ${MAX_DELETE_IDS} enquiries can be deleted at once.` }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ ok: false, message: 'Invalid request.' }, 400);
  }
  const parsed = parseDeleteIds(body);
  if ('error' in parsed) return json({ ok: false, message: parsed.error }, 400);

  const { data, error } = await admin.db.from('enquiries').delete().in('id', parsed.ids).select('id');
  if (error) {
    console.error('[admin] enquiry bulk delete failed:', error.message);
    return json({ ok: false, message: 'The enquiries could not be deleted. Please try again.' }, 500);
  }
  const ids = (data ?? []).map((r) => String(r.id));
  if (!ids.length) return json({ ok: false, message: 'These enquiries no longer exist (they may have been deleted already).' }, 404);
  return json({ ok: true, deleted: ids.length, ids, message: ids.length === 1 ? 'Enquiry deleted' : `${ids.length} enquiries deleted` });
}
