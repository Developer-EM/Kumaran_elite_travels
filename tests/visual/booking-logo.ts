/**
 * Before/after screenshots for the Booking page and the Ministry of Tourism logo on the Home hero.
 *
 * Usage:
 *   BASE_URL=http://localhost:3100 tsx tests/visual/booking-logo.ts capture before
 *   BASE_URL=http://localhost:3100 tsx tests/visual/booking-logo.ts capture after
 *   tsx tests/visual/booking-logo.ts compare
 *
 * Output: tests/visual/booking-logo/{before,after,diff}/<page>-<width>.png (git-ignored).
 * `compare` pixel-compares every page captured in both folders (zero tolerance, as compare.ts)
 * and, for Home, also the page below the hero card alone (the logo lives only in the card).
 * Deterministic like capture.ts: fake clock, reduced motion, fonts loaded, lazy images triggered;
 * the Maps iframe and the physics-driven polaroid gallery are masked (as in capture.ts), and the
 * Home reviews slider, whose slide at capture time varies from run to run.
 */
import { chromium, type Page } from 'playwright';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const ROOT = path.join('tests', 'visual', 'booking-logo');
const FIXED_TIME = new Date('2026-12-01T10:00:00+05:30');

/** Home is also captured at the extra widths the logo must work at. */
const PAGES: { name: string; path: string; widths: number[] }[] = [
  { name: 'home', path: '/', widths: [360, 375, 414, 768, 1024, 1440, 1920] },
  { name: 'services', path: '/services', widths: [375, 768, 1440, 1920] },
  { name: 'contact', path: '/contact', widths: [375, 768, 1440, 1920] },
  { name: 'booking', path: '/booking?service=airport', widths: [375, 768, 1440, 1920] },
];

const heightFor = (w: number) => (w < 768 ? 812 : w < 1024 ? 1024 : w < 1920 ? 900 : 1080);

async function settle(page: Page) {
  await page.evaluate(async () => {
    const faces = ['400 16px "Playfair Display"', '700 16px "Playfair Display"', '400 16px Inter', '600 16px Inter', '700 16px Inter'];
    await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => [])));
    await document.fonts.ready;
  });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 400) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.clock.runFor(250);
  }
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.clock.runFor(3000);
  await page
    .waitForFunction(() => Array.from(document.images).every((img) => img.complete), null, { timeout: 15000 })
    .catch(() => console.warn('  some images still loading'));
}

async function capture(label: string) {
  const base = process.env.BASE_URL ?? 'http://localhost:3100';
  const only = process.env.ONLY?.split(',');
  const out = path.join(ROOT, label);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    args: ['--disable-font-subpixel-positioning', '--disable-lcd-text', '--font-render-hinting=none', '--force-color-profile=srgb', '--disable-gpu'],
  });
  for (const p of PAGES) {
    if (only && !only.includes(p.name)) continue;
    for (const w of p.widths) {
      const context = await browser.newContext({ viewport: { width: w, height: heightFor(w) }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      await page.clock.install({ time: FIXED_TIME });
      const res = await page.goto(base + p.path, { waitUntil: 'load' });
      if (!res || res.status() >= 400) {
        console.log(`${p.name}-${w}: HTTP ${res?.status()} (not captured)`);
        await context.close();
        continue;
      }
      await settle(page);
      const file = path.join(out, `${p.name}-${w}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled', mask: [page.locator('iframe'), page.locator('#polaroidStage'), page.locator('.reviews-carousel-wrap')] });
      // Where the hero card ends (Home): the rest of the page must not move.
      const heroBottom = await page.evaluate(() => {
        const el = document.querySelector('.home-hero');
        return el ? Math.round(el.getBoundingClientRect().bottom + window.scrollY) : 0;
      });
      writeFileSync(file.replace(/\.png$/, '.json'), JSON.stringify({ heroBottom, errors }));
      console.log('captured', file, errors.length ? `console errors: ${errors.join(' | ')}` : '');
      await context.close();
    }
  }
  await browser.close();
}

function crop(png: PNG, top: number): PNG {
  const h = png.height - top;
  const out = new PNG({ width: png.width, height: h });
  PNG.bitblt(png, out, 0, top, png.width, h, 0, 0);
  return out;
}

function compare() {
  const diffDir = path.join(ROOT, 'diff');
  mkdirSync(diffDir, { recursive: true });
  const rows: string[] = [];
  let failures = 0;
  for (const f of readdirSync(path.join(ROOT, 'before')).filter((n) => n.endsWith('.png'))) {
    const after = path.join(ROOT, 'after', f);
    if (!existsSync(after)) {
      rows.push(`${f}\tMISSING after`);
      continue;
    }
    let a: PNG = PNG.sync.read(readFileSync(path.join(ROOT, 'before', f)));
    let b: PNG = PNG.sync.read(readFileSync(after));
    let note = '';
    if (f.startsWith('home-')) {
      // Home: the hero card gets the logo; everything from the card's bottom edge down must be identical.
      const meta = (dir: string) => JSON.parse(readFileSync(path.join(ROOT, dir, f.replace(/\.png$/, '.json')), 'utf8')) as { heroBottom: number };
      const [ta, tb] = [meta('before').heroBottom, meta('after').heroBottom];
      if (ta !== tb) {
        rows.push(`${f}\tFAIL\thero bottom moved ${ta} -> ${tb}`);
        failures++;
        continue;
      }
      a = crop(a, ta);
      b = crop(b, tb);
      note = ` (below the hero, from y=${ta})`;
    }
    if (a.width !== b.width || a.height !== b.height) {
      rows.push(`${f}\tFAIL\tsize ${a.width}x${a.height} -> ${b.width}x${b.height}${note}`);
      failures++;
      continue;
    }
    const diff = new PNG({ width: a.width, height: a.height });
    const changed = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
    if (changed) {
      writeFileSync(path.join(diffDir, f), PNG.sync.write(diff));
      failures++;
    }
    rows.push(`${f}\t${changed ? 'FAIL' : 'PASS'}\t${changed} px changed${note}`);
  }
  console.log(rows.join('\n'));
  console.log(failures ? `\n${failures} mismatch(es).` : '\nAll compared pages match.');
  process.exitCode = failures ? 1 : 0;
}

const [cmd, label] = process.argv.slice(2);
if (cmd === 'capture' && (label === 'before' || label === 'after')) capture(label).catch((e) => (console.error(e), process.exit(1)));
else if (cmd === 'compare') compare();
else {
  console.error('Usage: tsx tests/visual/booking-logo.ts capture <before|after> | compare');
  process.exit(1);
}
