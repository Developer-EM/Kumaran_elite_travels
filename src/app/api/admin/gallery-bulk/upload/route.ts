import { revalidatePath } from 'next/cache';
import { json, requireAdminApi } from '@/lib/admin/api';
import { storeImage } from '@/lib/admin/store-image';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Gallery bulk upload, step 1 (admin only): stores ONE photo, exactly like the single photo
 * upload (same 5 MB limit, type read from the bytes, same bucket). One request per file keeps each
 * body small. This is a route (not the server action) so the browser can show upload progress.
 * multipart/form-data: file. Returns { ok, url }.
 */
export async function POST(request: Request) {
  const admin = await requireAdminApi(request);
  if (admin instanceof Response) return admin;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ ok: false, error: 'Send the file as multipart/form-data.' }, 400);
  }
  const result = await storeImage(admin.db, form.get('file'));
  if (result.error !== undefined) return json({ ok: false, error: result.error }, result.error.startsWith('The upload failed') ? 502 : 400);
  revalidatePath('/admin/media');
  return json({ ok: true, url: result.url });
}
