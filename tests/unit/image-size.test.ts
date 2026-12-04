import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { probeImageSize, readImageSize } from '../../src/lib/image-size';

const solid = (width: number, height: number, channels: 3 | 4 = 3) =>
  sharp({ create: { width, height, channels, background: channels === 4 ? { r: 0, g: 0, b: 0, alpha: 0.5 } : '#336699' } });

test('readImageSize reads JPEG, PNG, WebP (lossy, lossless, extended) and AVIF', async () => {
  const cases: [string, Buffer, number, number][] = [
    ['jpeg', await solid(1234, 567).jpeg().toBuffer(), 1234, 567],
    ['png', await solid(1234, 567).png().toBuffer(), 1234, 567],
    ['webp lossy', await solid(1234, 567).webp().toBuffer(), 1234, 567],
    ['webp lossless', await solid(1234, 567).webp({ lossless: true }).toBuffer(), 1234, 567],
    ['webp alpha (VP8X)', await solid(801, 333, 4).webp().toBuffer(), 801, 333],
    ['avif', await solid(640, 480).avif().toBuffer(), 640, 480],
  ];
  for (const [name, buf, width, height] of cases) assert.deepEqual(readImageSize(buf), { width, height }, name);
});

test('readImageSize skips large EXIF blocks before the JPEG frame header', async () => {
  const buf = await solid(300, 200).jpeg().withMetadata({ exif: { IFD0: { ImageDescription: 'x'.repeat(20000) } } }).toBuffer();
  assert.deepEqual(readImageSize(buf), { width: 300, height: 200 });
});

test('readImageSize returns null for anything else', () => {
  assert.equal(readImageSize(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])), null);
  assert.equal(readImageSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')), null);
});

test('probeImageSize reads files in /public and refuses unsafe sources', async () => {
  assert.deepEqual(await probeImageSize('/assets/hero_bg_1.jpg', 'http://127.0.0.1:9'), { width: 1376, height: 768 });
  assert.equal(await probeImageSize('/../package.json', 'http://127.0.0.1:9'), null);
  assert.equal(await probeImageSize('javascript:alert(1)', 'http://127.0.0.1:9'), null);
  assert.equal(await probeImageSize(null, 'http://127.0.0.1:9'), null);
});
