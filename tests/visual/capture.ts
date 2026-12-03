/**
 * Visual regression capture for the 7 preserved pages.
 *
 * Usage:
 *   tsx tests/visual/capture.ts baseline   # legacy static site (BASE_URL, default http://localhost:4001)
 *   tsx tests/visual/capture.ts current    # rebuilt Next.js site (BASE_URL, default http://localhost:3000)
 *
 * Determinism: Playwright's fake clock drives timers/rAF, reduced motion stops the hero
 * slideshow and polaroid swing, the page is scrolled to fire IntersectionObservers, and
 * the third-party Google Maps iframe and the physics-driven polaroid gallery are masked
 * (gallery content is asserted via the DOM instead).
 */
import { chromium, type Page } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export const PAGES: { name: string; legacy: string; current: string }[] = [
  { name: 'home', legacy: '/index.html', current: '/' },
  { name: 'about', legacy: '/about.html', current: '/about' },
  { name: 'services', legacy: '/services.html', current: '/services' },
  { name: 'packages', legacy: '/package.html', current: '/packages' },
  { name: 'destinations', legacy: '/destinations.html', current: '/destinations' },
  { name: 'vehicles', legacy: '/vehicle.html', current: '/vehicles' },
  { name: 'contact', legacy: '/contact.html', current: '/contact' },
];

export const VIEWPORTS = [
  { label: '375', width: 375, height: 812 },
  { label: '768', width: 768, height: 1024 },
  { label: '1440', width: 1440, height: 900 },
];

const FIXED_TIME = new Date('2026-12-01T10:00:00+05:30');

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 400) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.clock.runFor(250);
  }
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.clock.runFor(3000);
  // Wait (bounded) for every image to finish loading; lazy images were triggered by the scroll above.
  await page
    .waitForFunction(() => Array.from(document.images).every((img) => img.complete), null, { timeout: 15000 })
    .catch(() => console.warn('  some images still loading'));
}

async function main() {
  const mode = process.argv[2];
  if (mode !== 'baseline' && mode !== 'current') throw new Error('mode must be "baseline" or "current"');
  const base = process.env.BASE_URL ?? (mode === 'baseline' ? 'http://localhost:4001' : 'http://localhost:3000');
  const only = process.env.ONLY?.split(',');
  const outDir = path.join('tests', 'visual', mode);
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    for (const p of PAGES) {
      if (only && !only.includes(p.name)) continue;
      const page = await context.newPage();
      await page.clock.install({ time: FIXED_TIME });
      const useLegacy = mode === 'baseline' || process.env.PATHS === 'legacy';
      const url = base + (useLegacy ? p.legacy : p.current);
      await page.goto(url, { waitUntil: 'load' });
      await settle(page);
      const file = path.join(outDir, `${p.name}-${vp.label}.png`);
      await page.screenshot({
        path: file,
        fullPage: true,
        animations: 'disabled',
        mask: [page.locator('iframe'), page.locator('#polaroidStage')],
      });
      console.log('captured', file);
      await page.close();
    }
    await context.close();
  }
  await browser.close();
}

if (process.argv[1]?.endsWith('capture.ts')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
