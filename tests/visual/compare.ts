/**
 * Pixel-compares tests/visual/current/*.png against tests/visual/baseline/*.png.
 * Writes diff images to tests/visual/diff/ and exits non-zero on any visible difference.
 *
 * "Visible" = a dense cluster: any BLOCK x BLOCK tile in which more than DENSITY of the pixels
 * changed. Two captures of the *unchanged* legacy site differ by sparse single-pixel glyph
 * antialiasing noise (~0.05% of pixels; measured max 9.6% of a 32px tile); a changed word, image, colour or a
 * layout shift always produces dense tiles. Page size must match exactly.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { PAGES, VIEWPORTS } from './capture';

const root = path.join('tests', 'visual');
const BLOCK = 32;
const DENSITY = 0.2;
mkdirSync(path.join(root, 'diff'), { recursive: true });

function denseTiles(diff: PNG): number {
  let tiles = 0;
  for (let by = 0; by < diff.height; by += BLOCK) {
    for (let bx = 0; bx < diff.width; bx += BLOCK) {
      let changed = 0;
      let total = 0;
      for (let y = by; y < Math.min(by + BLOCK, diff.height); y++) {
        for (let x = bx; x < Math.min(bx + BLOCK, diff.width); x++) {
          const i = (y * diff.width + x) * 4;
          total++;
          // pixelmatch paints changed pixels pure red; antialiasing pixels (yellow) are excluded
          if (diff.data[i] === 255 && diff.data[i + 1] === 0 && diff.data[i + 2] === 0) changed++;
        }
      }
      if (changed / total > DENSITY) tiles++;
    }
  }
  return tiles;
}

let failures = 0;
const only = process.env.ONLY?.split(',');
const rows: string[] = [];

for (const p of PAGES) {
  if (only && !only.includes(p.name)) continue;
  for (const vp of VIEWPORTS) {
    const name = `${p.name}-${vp.label}.png`;
    const basePath = path.join(root, 'baseline', name);
    const curPath = path.join(root, 'current', name);
    if (!existsSync(basePath) || !existsSync(curPath)) {
      rows.push(`${name}\tMISSING`);
      failures++;
      continue;
    }
    const a = PNG.sync.read(readFileSync(basePath));
    const b = PNG.sync.read(readFileSync(curPath));
    if (a.width !== b.width || a.height !== b.height) {
      rows.push(`${name}\tFAIL\tsize ${a.width}x${a.height} -> ${b.width}x${b.height}`);
      failures++;
      continue;
    }
    const diff = new PNG({ width: a.width, height: a.height });
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    const tiles = changed > 0 ? denseTiles(diff) : 0;
    if (changed > 0) writeFileSync(path.join(root, 'diff', name), PNG.sync.write(diff));
    if (tiles > 0) failures++;
    rows.push(`${name}\t${tiles === 0 ? 'PASS' : 'FAIL'}\t${changed} px changed, ${tiles} dense tile(s)`);
  }
}

console.log(rows.join('\n'));
console.log(failures === 0 ? '\nAll pages match baseline.' : `\n${failures} mismatch(es).`);
process.exit(failures === 0 ? 0 : 1);
