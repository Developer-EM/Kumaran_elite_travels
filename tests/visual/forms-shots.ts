/**
 * Screenshots of the public pages and of every admin add/edit form, for the "simplified admin
 * forms" before/after comparison. Runs against the app on the mock Supabase with seed content:
 *
 *   1. MOCK_CONTENT=seed npx tsx tests/mock-supabase/server.ts
 *   2. NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock-publishable \
 *      SUPABASE_SECRET_KEY=mock-secret CONTENT_SOURCE=supabase ADMIN_EMAILS= npx next dev -p 3101
 *   3. npx tsx tests/visual/forms-shots.ts before      # or: after
 *
 * Output: tests/visual/forms/<label>/ — PNGs, the public pages' HTML (to compare byte for byte)
 * and console-errors.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { adminLogin } from './enquiries-shots';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3101').replace(/\/$/, '');
const MOCK = (process.env.MOCK_URL ?? 'http://127.0.0.1:54329').replace(/\/$/, '');
const LABEL = process.argv[2] ?? 'before';
const OUT = `tests/visual/forms/${LABEL}`;
const PUBLIC_WIDTHS = [1440, 375];
const ADMIN_WIDTHS = LABEL === 'before' ? [1440, 375] : [1440, 768, 375];

export const PUBLIC_PAGES: [string, string][] = [
  ['home', '/'],
  ['vehicles', '/vehicles'],
  ['packages', '/packages'],
  ['package-detail', '/packages/ooty-getaway'],
  ['services', '/services'],
  ['destinations', '/destinations'],
  ['gallery', '/gallery'],
];

const firstId = async (table: string) => ((await (await fetch(`${MOCK}/__mock/tables/${table}`)).json()) as { id: string }[])[0].id;

async function adminForms(): Promise<[string, string][]> {
  const list: [string, string][] = [];
  for (const [key, table] of [
    ['vehicles', 'vehicles'],
    ['packages', 'packages'],
    ['services', 'services'],
    ['destinations', 'places'],
    ['gallery', 'gallery_items'],
    ['testimonials', 'testimonials'],
  ]) {
    list.push([`${key}-new`, `/admin/${key}/new`], [`${key}-edit`, `/admin/${key}/${await firstId(table)}`]);
  }
  list.push(['contact', '/admin/contact'], ['about', '/admin/about'], ['home', '/admin/home']);
  return list;
}

async function shoot(page: Page, name: string, path: string, widths: number[], errors: Record<string, string[]>) {
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    const errs: string[] = [];
    const onConsole = (m: { type(): string; text(): string }) => {
      if (m.type() === 'error') errs.push(m.text());
    };
    page.on('console', onConsole);
    await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true, caret: 'initial', animations: 'disabled' });
    page.off('console', onConsole);
    if (errs.length) errors[`${name}-${w}`] = errs;
    if (overflow) errors[`${name}-${w}`] = [...(errors[`${name}-${w}`] ?? []), 'horizontal scroll'];
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;');
  const page = await ctx.newPage();
  const errors: Record<string, string[]> = {};

  for (const [name, path] of PUBLIC_PAGES) {
    writeFileSync(`${OUT}/${name}.html`, await (await fetch(`${BASE}${path}`)).text());
    await shoot(page, `public-${name}`, path, PUBLIC_WIDTHS, errors);
  }
  await adminLogin(page);
  for (const [name, path] of await adminForms()) await shoot(page, `admin-${name}`, path, ADMIN_WIDTHS, errors);

  writeFileSync(`${OUT}/console-errors.json`, JSON.stringify(errors, null, 2));
  console.log(`Saved to ${OUT}`, Object.keys(errors).length ? errors : '(no console errors, no horizontal scroll)');
  await browser.close();
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('visual/forms-shots.ts')) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
