/**
 * Page-hero screenshots: every public page at 375, 768, 1440 and 1920 px, before and after a change.
 *
 * Usage (a running site at BASE_URL, default http://localhost:3200):
 *   tsx tests/visual/hero-shots.ts capture before   # -> tests/visual/hero/before/<page>-<width>.png
 *   tsx tests/visual/hero-shots.ts capture after
 *   tsx tests/visual/hero-shots.ts compare          # pixel diff of before/after (diffs in tests/visual/hero/diff)
 *   tsx tests/visual/hero-shots.ts pair             # About and Vehicles banners side by side -> tests/visual/hero/pair
 *
 * Deterministic like capture.ts: fake clock, reduced motion (slideshows rest on slide 1), fonts loaded
 * explicitly, lazy images triggered by scrolling, the Google Maps frame masked.
 * Pages whose hero is expected to change name an `align` selector: the compare then checks the page
 * from that element down (it may sit higher or lower after the change), and reports the hero apart.
 */
import { chromium, type Page } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const BASE = process.env.BASE_URL ?? 'http://localhost:3200';
const OUT = path.join('tests', 'visual', 'hero');

const PAGES: { name: string; path: string; align?: string }[] = [
  { name: 'home', path: '/' },
  { name: 'about', path: '/about' },
  { name: 'services', path: '/services' },
  { name: 'packages', path: '/packages' },
  { name: 'package-detail', path: '/packages/ooty-getaway' },
  { name: 'destinations', path: '/destinations' },
  { name: 'vehicles', path: '/vehicles', align: '.veh-tabs' },
  { name: 'gallery', path: '/gallery' },
  { name: 'contact', path: '/contact' },
];

const VIEWPORTS = [
  { label: '375', width: 375, height: 812 },
  { label: '768', width: 768, height: 1024 },
  { label: '1440', width: 1440, height: 900 },
  { label: '1920', width: 1920, height: 1080 },
];

const FIXED_TIME = new Date('2026-12-01T10:00:00+05:30');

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
    .waitForFunction(() => Array.from(document.images).every((img) => img.complete && (img.naturalWidth > 0 || !img.currentSrc)), null, { timeout: 45000 })
    .catch(() => console.warn('  some images still loading'));
}

/** Page geometry saved next to each screenshot: where the align element and the first hero end. */
interface Meta {
  alignTop: number | null;
  heroBottom: number;
  heroHeight: number;
  height: number;
}

async function capture(set: string) {
  const dir = path.join(OUT, set);
  mkdirSync(dir, { recursive: true });
  const only = process.env.ONLY?.split(',');
  const browser = await chromium.launch({
    args: ['--disable-font-subpixel-positioning', '--disable-lcd-text', '--font-render-hinting=none', '--force-color-profile=srgb', '--disable-gpu'],
  });
  const errors: string[] = [];
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    for (const p of PAGES) {
      if (only && !only.includes(p.name)) continue;
      const page = await context.newPage();
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`${p.name}@${vp.label}: ${m.text()}`);
      });
      page.on('pageerror', (e) => errors.push(`${p.name}@${vp.label}: ${e.message}`));
      await page.clock.install({ time: FIXED_TIME });
      await page.goto(BASE + p.path, { waitUntil: 'load' });
      await settle(page);
      const meta: Meta = await page.evaluate((align) => {
        const a = align ? document.querySelector(align) : null;
        const hero = document.querySelector('main > section, main > div');
        const r = hero?.getBoundingClientRect();
        return {
          alignTop: a ? Math.round(a.getBoundingClientRect().top + scrollY) : null,
          heroBottom: r ? Math.round(r.bottom + scrollY) : 0,
          heroHeight: r ? Math.round(r.height) : 0,
          height: document.documentElement.scrollHeight,
        };
      }, p.align ?? null);
      const file = path.join(dir, `${p.name}-${vp.label}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled', mask: [page.locator('iframe'), page.locator('#polaroidStage')] });
      writeFileSync(file.replace(/\.png$/, '.json'), JSON.stringify(meta));
      console.log('captured', file);
      await page.close();
    }
    await context.close();
  }
  await browser.close();
  writeFileSync(path.join(dir, 'console-errors.txt'), errors.join('\n'));
  console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
}

const readPng = (f: string) => PNG.sync.read(readFileSync(f));

/** Rows [from, to) of an image. */
function crop(img: PNG, from: number, to: number): PNG {
  const h = Math.max(0, Math.min(img.height, to) - from);
  const out = new PNG({ width: img.width, height: h });
  img.data.copy(out.data, 0, from * img.width * 4, (from + h) * img.width * 4);
  return out;
}

function diff(a: PNG, b: PNG, file: string): number | 'size' {
  if (a.width !== b.width || a.height !== b.height) return 'size';
  const out = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, out.data, a.width, a.height, { threshold: 0.1 });
  if (n) writeFileSync(file, PNG.sync.write(out));
  return n;
}

function compare() {
  mkdirSync(path.join(OUT, 'diff'), { recursive: true });
  const rows: string[] = ['| Page | Width | Result |', '|---|---|---|'];
  let changed = 0;
  for (const p of PAGES) {
    for (const vp of VIEWPORTS) {
      const name = `${p.name}-${vp.label}`;
      const bf = path.join(OUT, 'before', `${name}.png`);
      const af = path.join(OUT, 'after', `${name}.png`);
      if (!existsSync(bf) || !existsSync(af)) {
        rows.push(`| ${p.name} | ${vp.label} | missing |`);
        continue;
      }
      const a = readPng(bf);
      const b = readPng(af);
      let result: string;
      if (p.align) {
        const ma = JSON.parse(readFileSync(bf.replace(/\.png$/, '.json'), 'utf8')) as Meta;
        const mb = JSON.parse(readFileSync(af.replace(/\.png$/, '.json'), 'utf8')) as Meta;
        if (ma.alignTop == null || mb.alignTop == null) result = 'align element missing';
        else {
          const n = diff(crop(a, ma.alignTop, a.height), crop(b, mb.alignTop, b.height), path.join(OUT, 'diff', `${name}-below-hero.png`));
          result = `hero ${ma.heroHeight}px → ${mb.heroHeight}px (expected change); from \`${p.align}\` down: ${n === 'size' ? `height ${a.height - ma.alignTop} → ${b.height - mb.alignTop}` : n === 0 ? 'identical' : `${n} pixels differ`}`;
          if (n !== 0) changed++;
        }
      } else {
        const n = diff(a, b, path.join(OUT, 'diff', `${name}.png`));
        result = n === 'size' ? `size ${a.width}×${a.height} → ${b.width}×${b.height}` : n === 0 ? 'identical' : `${n} pixels differ`;
        if (n !== 0) changed++;
      }
      rows.push(`| ${p.name} | ${vp.label} | ${result} |`);
    }
  }
  const report = rows.join('\n');
  writeFileSync(path.join(OUT, 'compare.md'), report + '\n');
  console.log(report);
  console.log(changed ? `${changed} comparisons differ` : 'all identical');
}

/** The first viewport-height of About and Vehicles (after) next to each other, one image per width. */
function pair() {
  const dir = path.join(OUT, 'pair');
  mkdirSync(dir, { recursive: true });
  for (const vp of VIEWPORTS) {
    const a = readPng(path.join(OUT, 'after', `about-${vp.label}.png`));
    const v = readPng(path.join(OUT, 'after', `vehicles-${vp.label}.png`));
    const h = Math.min(vp.height, a.height, v.height);
    const gap = 24;
    const out = new PNG({ width: a.width + gap + v.width, height: h });
    out.data.fill(255);
    for (let y = 0; y < h; y++) {
      a.data.copy(out.data, y * out.width * 4, y * a.width * 4, (y + 1) * a.width * 4);
      v.data.copy(out.data, (y * out.width + a.width + gap) * 4, y * v.width * 4, (y + 1) * v.width * 4);
    }
    const file = path.join(dir, `about-vs-vehicles-${vp.label}.png`);
    writeFileSync(file, PNG.sync.write(out));
    console.log('wrote', file);
  }
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'capture' && arg) await capture(arg);
  else if (cmd === 'compare') compare();
  else if (cmd === 'pair') pair();
  else {
    console.error('usage: hero-shots.ts capture <before|after> | compare | pair');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
