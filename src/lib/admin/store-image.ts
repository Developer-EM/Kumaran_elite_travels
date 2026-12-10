import 'server-only';
import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { detectImageType, HERO_IMAGE_MAX_SIDE, MAX_UPLOAD_BYTES, MEDIA_BUCKET } from './media';

/** Upright, at most HERO_IMAGE_MAX_SIDE pixels on its longest side, WebP. Throws when unreadable. */
function toWebp(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes, { limitInputPixels: 50_000_000 })
    .rotate() // apply the camera's orientation
    .resize({ width: HERO_IMAGE_MAX_SIDE, height: HERO_IMAGE_MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

/**
 * Stores one uploaded image in the "media" bucket — the single image upload used by the admin
 * forms (uploadImage server action) and the Gallery bulk upload (/api/admin/gallery-bulk/upload).
 * Checks the size (5 MB) and reads the type from the file's bytes (JPEG, PNG, WebP or AVIF); the
 * browser-supplied name and type are not trusted. The browser resizes large photos beforehand
 * (components/admin/prepare-image.ts); here every photo is resized if needed and stored as WebP,
 * which also removes its metadata (camera, GPS position).
 */
export async function storeImage(db: SupabaseClient, file: unknown): Promise<{ url: string; error?: undefined } | { url?: undefined; error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose an image file.' };
  if (file.size > MAX_UPLOAD_BYTES) return { error: 'The image is larger than 5 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { error: 'Only JPEG, PNG, WebP or AVIF images can be uploaded.' };

  let body: Buffer;
  try {
    body = await toWebp(bytes);
  } catch {
    return { error: 'The image could not be read. Try another file.' };
  }

  const path = `uploads/${new Date().toISOString().slice(0, 10)}-${randomUUID().slice(0, 8)}.webp`;
  const { error } = await db.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: 'image/webp', upsert: false, cacheControl: '31536000' });
  if (error) {
    console.error('[admin] upload failed:', error.message);
    return { error: 'The upload failed. Please try again.' };
  }
  return { url: db.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl };
}
