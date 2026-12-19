/**
 * Natural pixel size of an image, read from the first bytes of the file (JPEG, PNG, WebP, AVIF).
 * The Home hero is sized from it, so it is never drawn larger than the image itself.
 */
import type { ImageSize } from '@/content/types';

/** Bytes read from a remote image: enough for the size header of JPEGs with large EXIF blocks. */
const HEAD_BYTES = 128 * 1024;
const TIMEOUT_MS = 4000;

const ok = (width: number, height: number): ImageSize | null =>
  width > 0 && height > 0 && width < 65536 && height < 65536 ? { width, height } : null;

export function readImageSize(b: Uint8Array): ImageSize | null {
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u32be = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

  // PNG: IHDR is always the first chunk.
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === 'PNG') return ok(u32be(16), u32be(20));

  // JPEG: walk the markers to the first start-of-frame (SOF0–SOF15, except DHT/JPG/DAC).
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return ok(u16be(i + 7), u16be(i + 5));
      i += 2 + u16be(i + 2);
    }
    return null;
  }

  // WebP: lossy (VP8), lossless (VP8L) or extended (VP8X).
  if (b.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
    const chunk = ascii(12, 4);
    if (chunk === 'VP8 ') return ok(u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (chunk === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return ok((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (chunk === 'VP8X') return ok(u24le(24) + 1, u24le(27) + 1);
    return null;
  }

  // AVIF/HEIF: the first "ispe" (image spatial extents) property box.
  if (b.length >= 12 && ascii(4, 4) === 'ftyp') {
    for (let i = 12; i + 20 <= b.length; i++) {
      if (b[i] === 0x69 && ascii(i, 4) === 'ispe') return ok(u32be(i + 8), u32be(i + 12));
    }
  }
  return null;
}

/** Production: sizes of the site's own photos, read at build time (a Worker has no file system). */
const LOCAL_SIZES: Record<string, [number, number]> = JSON.parse(process.env.LOCAL_IMAGE_SIZES || '{}');

async function readLocal(path: string): Promise<Uint8Array | null> {
  try {
    const [{ readFile }, { join, normalize }] = await Promise.all([import('node:fs/promises'), import('node:path')]);
    const clean = normalize(decodeURIComponent(path.split(/[?#]/)[0])).replace(/^([/\\])+/, '');
    if (clean.startsWith('..')) return null;
    return new Uint8Array(await readFile(join(process.cwd(), 'public', clean)));
  } catch {
    return null; // no file system (edge runtime) or not a file in /public: fetch it instead
  }
}

async function readRemote(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { headers: { Range: `bytes=0-${HEAD_BYTES - 1}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok || !res.body) return null;
    // A server may ignore Range and send the whole file: stop reading once there is enough.
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let total = 0;
    while (total < HEAD_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      total += value.length;
    }
    await reader.cancel().catch(() => {});
    const out = new Uint8Array(total);
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Size of a hero image given as a site path (/assets/…) or an https:// URL. `origin` is used to
 * fetch site paths when there is no file system. Null when the size cannot be read.
 */
export async function probeImageSize(src: string | null | undefined, origin: string): Promise<ImageSize | null> {
  if (!src) return null;
  if (src.startsWith('/') && !src.startsWith('//')) {
    const known = Object.hasOwn(LOCAL_SIZES, src) ? LOCAL_SIZES[src] : null;
    if (known) return { width: known[0], height: known[1] };
    const local = await readLocal(src);
    if (local) return readImageSize(local);
    const remote = await readRemote(origin.replace(/\/$/, '') + src);
    return remote ? readImageSize(remote) : null;
  }
  if (!/^https:\/\//i.test(src)) return null;
  const remote = await readRemote(src);
  return remote ? readImageSize(remote) : null;
}
