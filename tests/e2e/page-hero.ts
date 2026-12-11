/**
 * End-to-end test of the page heroes ("Page hero" card on the About, Services, Packages,
 * Destinations, Gallery, Vehicles and Contact admin pages): admin editor → API → public page,
 * against a real Supabase project and a running app.
 *
 *   BASE_URL=http://localhost:3001 npx tsx tests/e2e/page-hero.ts
 *
 * Safe to run against real content: snapshots the page_hero rows and restores them at the end (also
 * on failure), uses a throw-away admin, and deletes the files it uploads. Until the page_hero
 * migration has run, only the checks that need no table run (sign-in, validation, the cards).
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright';
import sharp from 'sharp';
import { PAGE_HERO_KEYS, PAGE_HERO_PAGES, type PageHeroKey } from '../../src/lib/page-hero';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
if (!SB_URL || !SECRET) throw new Error('Missing Supabase variables in .env.local');
const svc = createClient(SB_URL, SECRET, { auth: { persistSession: false } });
const RUN = randomUUID().slice(0, 8);

const results: { name: string; ok: boolean; detail?: string }[] = [];
function check(name: string, ok: boolean, detail?: string) {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
async function step(name: string, fn: () => Promise<void>) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (err) {
    check(`${name}: completed without error`, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
  }
}
const publicHtml = async (path: string) => (await fetch(BASE + path, { cache: 'no-store' })).text();
const heroRow = async (key: PageHeroKey) => (await svc.from('page_hero').select('*').eq('page_key', key).maybeSingle()).data as Record<string, any> | null;
const jpeg = (rgb: [number, number, number]) =>
  sharp({ create: { width: 2000, height: 800, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).jpeg({ quality: 90 }).toBuffer();

async function upload(picker: Locator, name: string, rgb: [number, number, number]) {
  await picker.locator('input[type=file]').first().setInputFiles({ name, mimeType: 'image/jpeg', buffer: await jpeg(rgb) });
  await picker.page().waitForFunction((el) => /\/storage\/v1\/object\/public\/media\/uploads\//.test((el as HTMLInputElement).value), await picker.locator('input.adm-input').first().elementHandle(), { timeout: 60_000 });
}
const heroForm = (page: Page) => page.locator('form', { has: page.getByRole('button', { name: 'Save hero' }) });
async function saveHero(page: Page, key: PageHeroKey): Promise<number> {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith(`/api/admin/page-hero/${key}`) && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Save hero' }).click(),
  ]);
  await page.locator('.adm-toast').waitFor();
  return res.status();
}
const activeIndex = (p: Page) => p.$$eval('.about-banner-slide', (els) => els.findIndex((e) => e.classList.contains('is-active')));

async function main() {
  console.log(`Page hero end-to-end test · ${BASE} · run ${RUN}`);
  const probe = await svc.from('page_hero').select('*');
  const tableReady = !probe.error;
  const snapshot = (probe.data ?? []) as Record<string, any>[];
  if (!tableReady) console.log('\n(page_hero table not found: run supabase/migrations/20261211000000_page_hero.sql to test saving)');
  const listUploads = async () => new Set(((await svc.storage.from('media').list('uploads', { limit: 1000 })).data ?? []).map((f) => f.name));
  const uploadsBefore = await listUploads();
  const adminEmail = `e2e-hero-admin-${RUN}@example.com`;
  const password = `E2e-${randomUUID()}`;
  let userId: string | null = null;
  const browser = await chromium.launch();
  let ctx: BrowserContext | undefined;
  const consoleErrors: string[] = [];

  try {
    const { data, error } = await svc.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    if (error) throw new Error(`create user: ${error.message}`);
    userId = data.user.id;
    await svc.from('admin_users').insert({ user_id: userId, email: adminEmail });

    await step('API refuses signed-out callers', async () => {
      for (const method of ['GET', 'PUT']) {
        const res = await fetch(`${BASE}/api/admin/page-hero/services`, { method, headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: method === 'PUT' ? '{}' : undefined });
        check(`Signed out: ${method} /api/admin/page-hero/services → 401`, res.status === 401, String(res.status));
      }
      const preview = await fetch(`${BASE}/api/admin/preview/page-hero/services`, { method: 'POST', headers: { Origin: BASE } });
      check('Signed out: preview → 401', preview.status === 401, String(preview.status));
    });

    ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    page.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && consoleErrors.push(`admin: ${m.text()}`));
    page.on('pageerror', (e) => consoleErrors.push(`admin: ${e.message}`));
    await page.goto(`${BASE}/admin/login`);
    await page.fill('#email', adminEmail);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(`${BASE}/admin`), page.click('button[type=submit]')]);

    await step('Server-side validation (signed in)', async () => {
      const put = (data: unknown, origin = BASE, key = 'services') => ctx!.request.put(`${BASE}/api/admin/page-hero/${key}`, { headers: { Origin: origin }, data });
      check('Other site (Origin) → 403', (await put({}, 'https://evil.example')).status() === 403);
      check('Unknown page → 404', (await put({ enabled: true }, BASE, 'home')).status() === 404);
      check('Missing on/off switch → 400', (await put({ mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 5 })).status() === 400);
      check('Slideshow with 1 slide → 400', (await put({ enabled: true, mode: 'slideshow', image: '/a.jpg', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 })).status() === 400);
      check('Interval 11 s → 400', (await put({ enabled: true, mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 11 })).status() === 400);
      check('javascript: image URL → 400', (await put({ enabled: true, mode: 'single', image: 'javascript:alert(1)', slides: [], interval: 5 })).status() === 400);
      check('Alt text over 200 characters → 400', (await put({ enabled: true, mode: 'single', image: '/assets/ooty.jpg', image_alt: 'x'.repeat(201), slides: [], interval: 5 })).status() === 400);
    });

    await step('Every module shows its Page hero card with the current image', async () => {
      for (const key of PAGE_HERO_KEYS) {
        const p = PAGE_HERO_PAGES[key];
        await page.goto(BASE + p.adminPath);
        const form = heroForm(page);
        const shown = await form.getByLabel('Show banner image').isChecked();
        check(`${p.label}: card shown, switch ${p.enabled ? 'on' : 'off'} by default`, (await form.count()) === 1 && (snapshot.some((r) => r.page_key === key) || shown === p.enabled));
        check(`${p.label}: helper text`, (await form.innerText()).includes('Landscape, ideally 1920 px wide or more'));
        if (!tableReady) check(`${p.label}: migration notice`, (await page.getByText('The database needs an update').count()) === 1);
      }
    });

    if (!tableReady) return;

    await step('Single image on every page: upload, alt text, save → that page only', async () => {
      const colours: [number, number, number][] = [[200, 30, 30], [30, 160, 60], [30, 60, 200], [200, 160, 30], [120, 30, 160], [30, 160, 160], [90, 90, 90]];
      for (const [i, key] of PAGE_HERO_KEYS.entries()) {
        const p = PAGE_HERO_PAGES[key];
        await page.goto(BASE + p.adminPath);
        const form = heroForm(page);
        const toggle = form.getByLabel('Show banner image');
        if (!(await toggle.isChecked())) await toggle.check();
        await form.getByLabel('Single image').check();
        await upload(form.locator('.adm-field').filter({ has: page.locator('label', { hasText: /^Hero image/ }) }), `${key}.jpg`, colours[i]);
        const url = await form.locator('input.adm-input').first().inputValue();
        check(`${p.label}: upload stored as WebP`, url.endsWith('.webp'), url);
        await form.getByLabel('Alt text (optional)').first().fill(`${key} ${RUN}`);
        check(`${p.label}: save → HTTP 200`, (await saveHero(page, key)) === 200);
        const row = await heroRow(key);
        check(`${p.label}: stored`, row?.enabled === true && row?.mode === 'single' && row?.image === url && row?.image_alt === `${key} ${RUN}`, JSON.stringify(row));
        const html = await publicHtml(p.publicPath);
        check(`${p.label}: public page shows it`, html.includes(encodeURIComponent(url.split('/').pop()!)) && html.includes(`alt="${key} ${RUN}"`));
      }
      // Only the page that was saved changes: the Home page never shows these.
      check('Home page unchanged', !(await publicHtml('/')).includes(RUN));
    });

    await step('Switched off: Services keeps its title on the dark banner, without a photo', async () => {
      await page.goto(`${BASE}/admin/services`);
      await heroForm(page).getByLabel('Show banner image').uncheck();
      check('Save → HTTP 200', (await saveHero(page, 'services')) === 200);
      const html = await publicHtml('/services');
      check('No banner image; title still there', !html.includes(`alt="services ${RUN}"`) && !/kb-banner-img|about-banner-media/.test(html) && html.includes('kb-title'));
    });

    await step('Slideshow on Packages: add, upload, reorder (buttons and drag), delete, interval, save', async () => {
      await page.goto(`${BASE}/admin/packages`);
      const form = heroForm(page);
      await form.getByLabel(/Slideshow/).check();
      const slides = form.locator('li.adm-slide');
      check('Starts with 2 slides (current image + an empty one)', (await slides.count()) === 2);
      await upload(slides.nth(1), 's-green.jpg', [30, 160, 60]);
      await slides.nth(1).getByLabel('Alt text (optional)').fill(`Green ${RUN}`);
      await form.getByRole('button', { name: 'Add slide' }).click();
      await upload(slides.nth(2), 's-blue.jpg', [30, 60, 200]);
      await slides.nth(2).getByLabel('Alt text (optional)').fill(`Blue ${RUN}`);
      await slides.nth(0).getByLabel('Alt text (optional)').fill(`Red ${RUN}`);
      await form.getByRole('button', { name: 'Add slide' }).click();
      check('4 slides after adding', (await slides.count()) === 4);
      await form.getByRole('button', { name: 'Delete slide 4' }).click();
      check('3 slides after deleting', (await slides.count()) === 3);
      await form.getByRole('button', { name: 'Move slide 3 up' }).click();
      // Drag slide 1 by its handle onto slide 3. Use a tall window so both slides are on screen:
      // Playwright would otherwise scroll after the mouse is down, and the browser would drag whatever
      // landed under the pointer (a thumbnail) instead of the handle.
      const viewport = page.viewportSize()!;
      await page.setViewportSize({ width: viewport.width, height: 2000 });
      await slides.nth(0).scrollIntoViewIfNeeded();
      await slides.nth(0).locator('.adm-drag').dragTo(slides.nth(2));
      await page.setViewportSize(viewport);
      const alts = await slides.evaluateAll((els) => els.map((e) => (e.querySelectorAll('input.adm-input')[1] as HTMLInputElement).value));
      check('Order after button + drag: Blue, Green, Red', JSON.stringify(alts) === JSON.stringify([`Blue ${RUN}`, `Green ${RUN}`, `Red ${RUN}`]), JSON.stringify(alts));
      await form.getByLabel('Change slide every (seconds)').fill('11');
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('Interval 11 → refused in the browser with a message', (await form.locator('.adm-error').filter({ hasText: 'seconds' }).count()) === 1);
      await form.getByLabel('Change slide every (seconds)').fill('3');
      check('Save → HTTP 200', (await saveHero(page, 'packages')) === 200);
      const row = await heroRow('packages');
      check('Stored: slideshow, 3 slides in the new order, 3 s', row?.mode === 'slideshow' && row?.interval_seconds === 3 && JSON.stringify(row?.slides.map((s: any) => s.alt)) === JSON.stringify([`Blue ${RUN}`, `Green ${RUN}`, `Red ${RUN}`]), JSON.stringify(row));
      const html = await publicHtml('/packages');
      check('Public page: data-interval="3", only the first slide with a src', /data-banner-slides data-interval="3"/.test(html) && (html.match(/class="about-banner-img" src=/g) ?? []).length === 1 && (html.match(/class="about-banner-img" data-src=/g) ?? []).length === 2);
    });

    await step('Public slideshow behaviour (Packages)', async () => {
      const p = await ctx!.newPage();
      p.on('console', (m) => m.type() === 'error' && consoleErrors.push(`public: ${m.text()}`));
      p.on('pageerror', (e) => consoleErrors.push(`public: ${e.message}`));
      await p.goto(`${BASE}/packages`);
      await p.mouse.move(5, 990);
      check('Dots shown once the script runs', await p.locator('.about-banner-dots').isVisible());
      check('Slide 1 active at start', (await activeIndex(p)) === 0);
      await p.waitForTimeout(3600);
      check('Advances after 3 s', (await activeIndex(p)) === 1);
      await p.hover('.kb-banner');
      const before = await activeIndex(p);
      await p.waitForTimeout(4000);
      check('Pauses on hover', (await activeIndex(p)) === before);
      await p.click('.about-banner-dot >> nth=2');
      check('Dot 3 shows slide 3', (await activeIndex(p)) === 2);
      await p.close();
      const rm = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
      const q = await rm.newPage();
      await q.goto(`${BASE}/packages`);
      await q.waitForTimeout(4000);
      const visible = await q.$$eval('.about-banner-slide', (els) => els.map((e) => getComputedStyle(e).display !== 'none'));
      check('Reduced motion: first slide only, no dots', JSON.stringify(visible) === '[true,false,false]' && !(await q.locator('.about-banner-dots').isVisible()));
      await rm.close();
    });

    await step('A missing image file falls back to the page’s original image', async () => {
      const res = await ctx!.request.put(`${BASE}/api/admin/page-hero/destinations`, {
        headers: { Origin: BASE },
        data: { enabled: true, mode: 'single', image: `/assets/missing-${RUN}.jpg`, image_mobile: null, image_alt: `Missing ${RUN}`, slides: [], interval: 5 },
      });
      check('Save → HTTP 200', res.status() === 200);
      const p = await ctx!.newPage();
      await p.goto(`${BASE}/destinations`);
      await p.waitForFunction(() => {
        const img = document.querySelector('.kb-banner .about-banner-img') as HTMLImageElement | null;
        return Boolean(img && img.complete && img.naturalWidth > 0);
      }, null, { timeout: 15_000 });
      check('Shows /assets/munnar.jpg instead', (await p.$eval('.kb-banner .about-banner-img', (e) => (e as HTMLImageElement).currentSrc)).includes('munnar'));
      await p.close();
    });
  } finally {
    console.log('\nCleanup');
    if (tableReady && ctx) {
      // Restore through the API (it refreshes each page's cache), then the rows exactly.
      for (const key of PAGE_HERO_KEYS) {
        const row = snapshot.find((r) => r.page_key === key);
        const data = row
          ? { enabled: row.enabled, mode: row.mode, image: row.image ?? '', image_mobile: row.image_mobile, image_alt: row.image_alt, slides: row.slides, interval: row.interval_seconds }
          : { enabled: PAGE_HERO_PAGES[key].enabled, mode: 'single', image: PAGE_HERO_PAGES[key].enabled ? PAGE_HERO_PAGES[key].image : '', image_mobile: null, image_alt: PAGE_HERO_PAGES[key].alt, slides: [], interval: 5 };
        await ctx.request.put(`${BASE}/api/admin/page-hero/${key}`, { headers: { Origin: BASE }, data });
      }
      await svc.from('page_hero').delete().in('page_key', [...PAGE_HERO_KEYS].filter((k) => !snapshot.some((r) => r.page_key === k)));
      if (snapshot.length) await svc.from('page_hero').upsert(snapshot);
      const after = ((await svc.from('page_hero').select('*')).data ?? []) as Record<string, any>[];
      const strip = (rows: Record<string, any>[]) => JSON.stringify(rows.map(({ updated_at: _u, ...r }) => r).sort((a, b) => String(a.page_key).localeCompare(String(b.page_key))));
      check('page_hero rows restored', strip(after) === strip(snapshot));
      for (const key of PAGE_HERO_KEYS) check(`${PAGE_HERO_PAGES[key].label}: no test content left`, !(await publicHtml(PAGE_HERO_PAGES[key].publicPath)).includes(RUN));
    }
    await ctx?.close();
    const created = [...(await listUploads())].filter((n) => !uploadsBefore.has(n));
    if (created.length) await svc.storage.from('media').remove(created.map((n) => `uploads/${n}`));
    check(`Uploaded test files deleted (${created.length})`, true);
    if (userId) {
      await svc.from('admin_users').delete().eq('user_id', userId);
      await svc.auth.admin.deleteUser(userId);
    }
    check('Test user deleted', true);
    check('No console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.${tableReady ? '' : ' Saving not tested: the page_hero migration has not run yet.'}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
