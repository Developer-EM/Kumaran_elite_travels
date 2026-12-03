/**
 * Pixel-compares tests/visual/current/*.png against tests/visual/baseline/*.png.
 * Writes diff images to tests/visual/diff/ and exits non-zero on any difference.
 *
 * Zero tolerance: any changed pixel (pixelmatch threshold 0.1, antialiasing excluded) or any
 * change in page size fails. Two captures of the unchanged legacy site are pixel-identical
 * (fonts are loaded explicitly and time is faked), so any difference is a real change.
 * Sensitivity self-test: MUTATE=1 in capture.ts removes one letter from one heading → must FAIL.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { PAGES, VIEWPORTS } from './capture';

const root = path.join('tests', 'visual');
mkdirSync(path.join(root, 'diff'), { recursive: true });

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
    if (changed > 0) {
      writeFileSync(path.join(root, 'diff', name), PNG.sync.write(diff));
      failures++;
    }
    rows.push(`${name}\t${changed === 0 ? 'PASS' : 'FAIL'}\t${changed} px changed`);
  }
}

console.log(rows.join('\n'));
console.log(failures === 0 ? '\nAll pages match baseline.' : `\n${failures} mismatch(es).`);
process.exit(failures === 0 ? 0 : 1);
