import { json, requireAdminApi } from '@/lib/admin/api';
import { isEnquiryId } from '@/lib/admin/enquiries';

export const dynamic = 'force-dynamic';

type Params = Promise<{ id: string }>;

/**
 * DELETE /api/admin/enquiries/<id> — deletes one enquiry for good (admin only; the Delete buttons
 * in /admin/enquiries and on an enquiry's page). Runs as the signed-in admin (RLS "admin delete").
 *   200 { ok: true, deleted: 1, ids: [id] }
 *   400 invalid id · 401 not signed in · 403 another site · 404 not found · 500 database error
 */
export async function DELETE(request: Request, { params }: { params: Params }) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  const { id } = await params;
  if (!isEnquiryId(id)) return json({ ok: false, message: 'Invalid enquiry id.' }, 400);

  const { data, error } = await admin.db.from('enquiries').delete().eq('id', id.toLowerCase()).select('id');
  if (error) {
    console.error('[admin] enquiry delete failed:', error.message);
    return json({ ok: false, message: 'The enquiry could not be deleted. Please try again.' }, 500);
  }
  if (!data?.length) return json({ ok: false, message: 'This enquiry no longer exists (it may have been deleted already).' }, 404);
  return json({ ok: true, deleted: 1, ids: [String(data[0].id)], message: 'Enquiry deleted' });
}
