import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { json, requireAdminApi } from '@/lib/admin/api';
import { detectImageType, detectVideoType, HERO_IMAGE_MAX_SIDE, MAX_UPLOAD_BYTES, MAX_VIDEO_BYTES, MEDIA_BUCKET } from '@/lib/admin/media';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HERO_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Hero media upload (admin only). multipart/form-data: file, kind = "image" | "video".
 *   image: JPEG/PNG/WebP up to 5 MB → resized to fit 2560 px and stored as WebP
 *   video: MP4/WebM up to 25 MB, stored as-is
 * The file type is read from its bytes; the browser-supplied type and name are not trusted.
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
  const kind = form.get('kind');
  const file = form.get('file');
  if (kind !== 'image' && kind !== 'video') return json({ ok: false, error: 'Unknown upload kind.' }, 400);
  if (!(file instanceof File) || file.size === 0) return json({ ok: false, error: 'Choose a file.' }, 400);

  const limit = kind === 'image' ? MAX_UPLOAD_BYTES : MAX_VIDEO_BYTES;
  if (file.size > limit) return json({ ok: false, error: `The ${kind} is larger than ${limit / 1024 / 1024} MB.` }, 413);
  const bytes = new Uint8Array(await file.arrayBuffer());

  let body: Uint8Array | Buffer = bytes;
  let mime: string;
  let ext: string;
  let meta: Record<string, number> = {};
  if (kind === 'image') {
    const type = detectImageType(bytes);
    if (!type || !HERO_IMAGE_TYPES.includes(type.mime)) return json({ ok: false, error: 'Only JPEG, PNG or WebP images can be uploaded.' }, 400);
    try {
      const { data, info } = await sharp(bytes, { limitInputPixels: 50_000_000 })
        .rotate() // apply the camera's orientation
        .resize({ width: HERO_IMAGE_MAX_SIDE, height: HERO_IMAGE_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      body = data;
      meta = { width: info.width, height: info.height };
    } catch {
      return json({ ok: false, error: 'The image could not be read. Try another file.' }, 400);
    }
    mime = 'image/webp';
    ext = 'webp';
  } else {
    const type = detectVideoType(bytes);
    if (!type) return json({ ok: false, error: 'Only MP4 or WebM videos can be uploaded.' }, 400);
    mime = type.mime;
    ext = type.ext;
  }

  const path = `uploads/${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await admin.db.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: mime, upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[admin] hero upload failed:', error.message);
    return json({ ok: false, error: 'The upload failed. Please try again.' }, 502);
  }
  const url = admin.db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
  return json({ ok: true, url, bytes: body.byteLength, mime, ...meta });
}
