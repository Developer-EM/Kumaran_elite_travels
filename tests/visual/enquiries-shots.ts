/**
 * Screenshots of /admin/enquiries at 375, 768, 1024, 1440 and 1920 px, plus layout measurements
 * (page-level horizontal scroll, wrapped phone numbers / dates, header label sizes).
 * Runs against the app started on the mock Supabase (tests/mock-supabase/server.ts), never production.
 *
 *   BASE_URL=http://localhost:3101 npx tsx tests/visual/enquiries-shots.ts before|after
 * Output: tests/visual/enquiries/<label>-<width>.png and <label>-metrics.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3101').replace(/\/$/, '');
const LABEL = process.argv[2] ?? 'current';
const OUT = 'tests/visual/enquiries';
const WIDTHS = [375, 768, 1024, 1440, 1920];

export async function adminLogin(page: Page) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#email', 'admin@mock.test');
  await page.fill('#password', 'mock-password-123');
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/admin/login'), { timeout: 60_000 }), page.click('button[type=submit]')]);
}

/** Lines a piece of text takes (height / line-height). */
const MEASURE = () => {
  const lines = (el: Element) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const rects = [...r.getClientRects()].filter((x) => x.width > 0);
    return new Set(rects.map((x) => Math.round(x.top))).size;
  };
  const visible = (el: Element) => (el as HTMLElement).offsetParent !== null;
  const phones = [...document.querySelectorAll('a[href^="tel:"]')].filter(visible).map((a) => ({ text: a.textContent, lines: lines(a) }));
  const heads = [...document.querySelectorAll('.adm-table thead th')].filter(visible).map((th) => {
    const s = getComputedStyle(th);
    const inner = th.querySelector('span') ?? th;
    const si = getComputedStyle(inner);
    return { text: th.textContent?.trim(), fontSize: si.fontSize, weight: si.fontWeight, letterSpacing: si.letterSpacing, color: si.color, thFont: s.fontSize };
  });
  const firstCells = [...document.querySelectorAll('.adm-table tbody tr:first-child td')].filter(visible).map((td) => ({ text: td.textContent?.trim().slice(0, 40), lines: lines(td), width: Math.round(td.getBoundingClientRect().width) }));
  return {
    viewport: window.innerWidth,
    pageScrollWidth: document.documentElement.scrollWidth,
    pageHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
    tableWidth: Math.round(document.querySelector('.adm-table')?.getBoundingClientRect().width ?? 0),
    wrapWidth: Math.round(document.querySelector('.adm-table')?.parentElement?.getBoundingClientRect().width ?? 0),
    phonesWrapped: phones.filter((p) => p.lines > 1).length,
    phonesShown: phones.length,
    heads,
    firstRow: firstCells,
  };
};

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;'); // tsx helper used inside evaluated functions
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await adminLogin(page);
  const metrics: Record<number, unknown> = {};
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(`${BASE}/admin/enquiries`, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${OUT}/${LABEL}-${w}.png`, fullPage: true, caret: 'initial' });
    metrics[w] = await page.evaluate(MEASURE);
    console.log(w, JSON.stringify(metrics[w]).slice(0, 400));
  }
  writeFileSync(`${OUT}/${LABEL}-metrics.json`, JSON.stringify({ metrics, consoleErrors: errors }, null, 2));
  console.log('console errors:', errors);
  await browser.close();
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('enquiries-shots.ts')) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
