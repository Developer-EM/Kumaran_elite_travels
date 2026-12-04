import { revalidatePath, revalidateTag } from 'next/cache';
import { CONTENT_TAG } from '@/lib/content';
import { json, requireAdminApi } from '@/lib/admin/api';
import { parseAnnouncement } from '@/lib/admin/announcement';
import { ANNOUNCEMENT_FIELDS } from '@/lib/admin/schema';
import { submittedValues } from '@/lib/admin/fields';

export const dynamic = 'force-dynamic';

/** Saves the announcement bar (admin only). Body: the editor's form fields (multipart). Answers in ActionState shape. */
export async function PUT(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, message: 'Invalid request.', nonce: Date.now() }, 400);
  }
  const { data, errors } = parseAnnouncement(form);
  if (Object.keys(errors).length)
    return json({ ok: false, message: 'Please fix the highlighted fields.', errors, values: submittedValues(ANNOUNCEMENT_FIELDS, form), nonce: Date.now() }, 400);

  const { error } = await admin.db.from('announcement_bar').upsert({ id: 1, ...data });
  if (error) {
    console.error('[admin] announcement save failed:', error.message);
    return json({ ok: false, message: 'The change could not be saved. Please try again.', values: submittedValues(ANNOUNCEMENT_FIELDS, form), nonce: Date.now() }, 500);
  }
  revalidateTag(CONTENT_TAG);
  revalidatePath('/admin/announcement');
  return json({ ok: true, message: 'Saved. The website is updated.', nonce: Date.now() });
}
