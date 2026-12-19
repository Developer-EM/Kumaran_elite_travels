import 'server-only';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { readImageSize } from '../image-size';
import { HERO_IMAGE_MAX_SIDE } from './media';

const MAX_PIXELS = 50_000_000;

/**
 * Upright, at most HERO_IMAGE_MAX_SIDE pixels on its longest side, WebP without metadata (camera,
 * GPS position). Made by Cloudflare Images (the IMAGES binding in wrangler.jsonc): sharp does not
 * run on Workers. Throws when the image is unreadable or has too many pixels.
 */
export async function toWebp(bytes: Uint8Array<ArrayBuffer>): Promise<{ data: Uint8Array<ArrayBuffer>; width: number; height: number }> {
  const natural = readImageSize(bytes);
  if (!natural || natural.width * natural.height > MAX_PIXELS) throw new Error('Unreadable or too large image');
  const images = getCloudflareContext().env.IMAGES;
  if (!images) throw new Error('The IMAGES binding is missing (wrangler.jsonc)');
  const result = await images
    .input(new Blob([bytes]).stream())
    .transform({ width: HERO_IMAGE_MAX_SIDE, height: HERO_IMAGE_MAX_SIDE, fit: 'scale-down' })
    .output({ format: 'image/webp', quality: 82 });
  const data = new Uint8Array(await result.response().arrayBuffer());
  const size = readImageSize(data);
  if (!size) throw new Error('Cloudflare Images returned no image');
  return { data, ...size };
}
