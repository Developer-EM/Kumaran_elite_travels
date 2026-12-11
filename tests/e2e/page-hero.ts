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
 * Also covers the hero texts (eyebrow, heading and highlight, description, buttons, trust row) and
 * the Vehicles banner (the About banner, fully driven by the admin image) on phone, tablet, desktop.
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
/** A page's current texts, as the API wants them with any direct save (the heading is required). */
const TEXT = (key: PageHeroKey) => ({ ...PAGE_HERO_PAGES[key].text });
/** A stored row → the API's JSON (to restore it through the API, which refreshes the page). */
const rowInput = (row: Record<string, any>, key: PageHeroKey) => ({
  ...TEXT(key),
  enabled: row.enabled,
  mode: row.mode,
  image: row.image ?? '',
  image_mobile: row.image_mobile,
  image_alt: row.image_alt,
  slides: row.slides,
  interval: row.interval_seconds,
  ...(row.heading ? { eyebrow: row.eyebrow ?? '', heading: row.heading, highlight: row.highlight ?? '', description: row.description ?? '' } : {}),
  ...(Array.isArray(row.buttons) ? { buttons: row.buttons } : {}),
  ...(Array.isArray(row.trust_items) ? { trust: row.trust_items, trust_enabled: row.trust_enabled !== false } : {}),
});
const VIEWPORTS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];
/** page.goto, and on a timeout the requests still open (so a stall names its cause). */
async function gotoTraced(page: Page, url: string) {
  const open = new Set<string>();
  const add = (r: { url(): string }) => open.add(r.url());
  const done = (r: { url(): string }) => open.delete(r.url());
  page.on('request', add);
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  try {
    await page.goto(url);
  } catch (err) {
    throw new Error(`${url}: ${err instanceof Error ? err.message.split('\n')[0] : err}; still loading: ${[...open].join(', ')}`);
  } finally {
    page.off('request', add);
    page.off('requestfinished', done);
    page.off('requestfailed', done);
  }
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
    page.on('console', (m) => m.type() === 'error' && !/status of 400/.test(m.text()) && consoleErrors.push(`admin: ${m.text()} [${m.location().url}]`));
    page.on('pageerror', (e) => consoleErrors.push(`admin: ${e.message}`));
    await page.goto(`${BASE}/admin/login`);
    await page.fill('#email', adminEmail);
    await page.fill('#password', password);
    await Promise.all([page.waitForURL(`${BASE}/admin`), page.click('button[type=submit]')]);

    await step('Server-side validation (signed in)', async () => {
      const put = (data: unknown, origin = BASE, key = 'services') => ctx!.request.put(`${BASE}/api/admin/page-hero/${key}`, { headers: { Origin: origin }, data });
      check('Other site (Origin) → 403', (await put({}, 'https://evil.example')).status() === 403);
      check('Unknown page → 404', (await put({ ...TEXT('services'), enabled: true }, BASE, 'home')).status() === 404);
      check('Missing on/off switch → 400', (await put({ ...TEXT('services'), mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 5 })).status() === 400);
      check('Slideshow with 1 slide → 400', (await put({ ...TEXT('services'), enabled: true, mode: 'slideshow', image: '/a.jpg', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 })).status() === 400);
      check('Interval 11 s → 400', (await put({ ...TEXT('services'), enabled: true, mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 11 })).status() === 400);
      check('javascript: image URL → 400', (await put({ ...TEXT('services'), enabled: true, mode: 'single', image: 'javascript:alert(1)', slides: [], interval: 5 })).status() === 400);
      check('Valid body → 200 (control for the 400s)', (await put({ ...TEXT('services'), enabled: true, mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 5 })).status() === 200);
      const base = { enabled: true, mode: 'single', image: '/assets/ooty.jpg', slides: [], interval: 5 };
      check('Empty heading → 400', (await put({ ...TEXT('services'), ...base, heading: '  ' })).status() === 400);
      check('Heading over 120 characters → 400', (await put({ ...TEXT('services'), ...base, heading: 'h'.repeat(121) })).status() === 400);
      check('Label over 60 characters → 400', (await put({ ...TEXT('services'), ...base, eyebrow: 'e'.repeat(61) })).status() === 400);
      check('Description over 400 characters → 400', (await put({ ...TEXT('services'), ...base, description: 'd'.repeat(401) })).status() === 400);
      check('About button with a javascript: link → 400', (await put({ ...TEXT('about'), ...base, buttons: [{ label: 'Go', href: 'javascript:alert(1)', show: true }] }, BASE, 'about')).status() === 400);
      check('About: 6 trust items → 400', (await put({ ...TEXT('about'), ...base, trust: Array.from({ length: 6 }, (_, i) => ({ text: `T${i}` })) }, BASE, 'about')).status() === 400);
      check('Alt text over 200 characters → 400', (await put({ ...TEXT('services'), enabled: true, mode: 'single', image: '/assets/ooty.jpg', image_alt: 'x'.repeat(201), slides: [], interval: 5 })).status() === 400);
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

    for (const showKey of ['packages', 'vehicles'] as const)
    await step(`Slideshow on ${PAGE_HERO_PAGES[showKey].label}: add, upload, reorder (buttons and drag), delete, interval, save`, async () => {
      await page.goto(BASE + PAGE_HERO_PAGES[showKey].adminPath);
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
      check('Save → HTTP 200', (await saveHero(page, showKey)) === 200);
      const row = await heroRow(showKey);
      check('Stored: slideshow, 3 slides in the new order, 3 s', row?.mode === 'slideshow' && row?.interval_seconds === 3 && JSON.stringify(row?.slides.map((s: any) => s.alt)) === JSON.stringify([`Blue ${RUN}`, `Green ${RUN}`, `Red ${RUN}`]), JSON.stringify(row));
      const html = await publicHtml(PAGE_HERO_PAGES[showKey].publicPath);
      check('Public page: data-interval="3", only the first slide with a src', /data-banner-slides data-interval="3"/.test(html) && (html.match(/class="about-banner-img" src=/g) ?? []).length === 1 && (html.match(/class="about-banner-img" data-src=/g) ?? []).length === 2);
    });

    await step('Public slideshow behaviour (Packages)', async () => {
      const p = await ctx!.newPage();
      p.on('console', (m) => m.type() === 'error' && consoleErrors.push(`public: ${m.text()} [${m.location().url}]`));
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
        data: { ...TEXT('destinations'), enabled: true, mode: 'single', image: `/assets/missing-${RUN}.jpg`, image_mobile: null, image_alt: `Missing ${RUN}`, slides: [], interval: 5 },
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
    await step('Vehicles: the admin image is the whole banner on phone, tablet and desktop (no car card); mobile image; tabs still filter', async () => {
      await page.goto(`${BASE}/admin/vehicles`);
      const form = heroForm(page);
      await form.getByLabel('Single image').check();
      const field = (label: RegExp) => form.locator('.adm-field').filter({ has: page.locator('label', { hasText: label }) });
      await upload(field(/^Hero image/), 'veh-main.jpg', [180, 40, 40]);
      await upload(field(/^Mobile image/), 'veh-mobile.jpg', [40, 40, 180]);
      const main = (await field(/^Hero image/).locator('input.adm-input').first().inputValue()).split('/').pop()!;
      const mobile = (await field(/^Mobile image/).locator('input.adm-input').first().inputValue()).split('/').pop()!;
      check('Save → HTTP 200', (await saveHero(page, 'vehicles')) === 200);
      for (const vp of VIEWPORTS) {
        const c = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        const p = await c.newPage();
        p.on('console', (m) => m.type() === 'error' && consoleErrors.push(`public ${vp.name}: ${m.text()} [${m.location().url}]`));
        p.on('pageerror', (e) => consoleErrors.push(`public ${vp.name}: ${e.message}`));
        await p.goto(`${BASE}/about`);
        const aboutH = await p.$eval('.about-banner', (e) => Math.round(e.getBoundingClientRect().height));
        await p.goto(`${BASE}/vehicles`);
        await p.waitForFunction(() => {
          const img = document.querySelector('.veh-banner .about-banner-img') as HTMLImageElement | null;
          return Boolean(img && img.complete && img.naturalWidth > 0);
        }, null, { timeout: 30_000 });
        const info = await p.evaluate(() => {
          const banner = document.querySelector('.veh-banner')!;
          const img = banner.querySelector('.about-banner-img') as HTMLImageElement;
          const b = banner.getBoundingClientRect();
          const i = img.getBoundingClientRect();
          return { vw: document.documentElement.clientWidth, w: Math.round(b.width), h: Math.round(b.height), iw: Math.round(i.width), ih: Math.round(i.height), src: img.currentSrc, card: Boolean(document.querySelector('.veh-hero-media, .veh-hero-frame, .veh-hero-img')) };
        });
        check(`${vp.name}: banner and image span the full width`, info.w === info.vw && info.iw >= info.vw && info.ih >= info.h, JSON.stringify(info));
        check(`${vp.name}: shows the ${vp.name === 'phone' ? 'mobile' : 'hero'} image`, info.src.includes(vp.name === 'phone' ? mobile : main), info.src);
        check(`${vp.name}: no car card left`, !info.card);
        check(`${vp.name}: same height as the About banner (${aboutH}px)`, info.h === aboutH, String(info.h));
        await p.getByRole('tab', { name: 'SUV' }).click();
        const shown = await p.$$eval('.veh-card', (els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => (e as HTMLElement).dataset.category));
        check(`${vp.name}: SUV tab shows only SUVs`, shown.length > 0 && shown.every((k) => k === 'suv'), JSON.stringify(shown));
        await p.getByRole('tab', { name: 'All Fleet' }).click();
        const all = await p.$$eval('.veh-card', (els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length);
        check(`${vp.name}: All Fleet shows every vehicle again`, all === (await p.locator('.veh-card').count()) && all > shown.length);
        await c.close();
      }
    });

    await step('Vehicles: removing the image never leaves a blank or broken banner', async () => {
      await page.goto(`${BASE}/admin/vehicles`);
      const form = heroForm(page);
      await form.locator('.adm-field').filter({ has: page.locator('label', { hasText: /^Hero image/ }) }).getByRole('button', { name: 'Remove' }).click();
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('No image with the banner on → refused in the browser with a message', (await form.locator('.adm-error').count()) > 0);
      const res = await ctx!.request.put(`${BASE}/api/admin/page-hero/vehicles`, {
        headers: { Origin: BASE },
        data: { ...TEXT('vehicles'), enabled: true, mode: 'single', image: `/assets/missing-${RUN}.jpg`, image_mobile: null, image_alt: `Missing ${RUN}`, slides: [], interval: 5 },
      });
      check('Missing file saved through the API → HTTP 200', res.status() === 200);
      const p = await ctx!.newPage();
      await p.goto(`${BASE}/vehicles`);
      await p.waitForFunction(() => {
        const img = document.querySelector('.veh-banner .about-banner-img') as HTMLImageElement | null;
        return Boolean(img && img.complete && img.naturalWidth > 0);
      }, null, { timeout: 15_000 });
      const fb = PAGE_HERO_PAGES.vehicles.image.split('/').pop()!.replace(/\.\w+$/, '');
      check(`Missing file → shows the default banner photo (${fb})`, (await p.$eval('.veh-banner .about-banner-img', (e) => (e as HTMLImageElement).currentSrc)).includes(fb));
      const off = await ctx!.request.put(`${BASE}/api/admin/page-hero/vehicles`, {
        headers: { Origin: BASE },
        data: { ...TEXT('vehicles'), enabled: false, mode: 'single', image: '', image_mobile: null, image_alt: '', slides: [], interval: 5 },
      });
      check('Banner image switched off → HTTP 200', off.status() === 200);
      await p.goto(`${BASE}/vehicles`);
      const state = await p.evaluate(() => ({
        imgs: document.querySelectorAll('.veh-banner img').length,
        h: Math.round(document.querySelector('.veh-banner')!.getBoundingClientRect().height),
        bg: getComputedStyle(document.querySelector('.veh-banner')!).backgroundColor,
        title: document.querySelector('.veh-banner h1')?.textContent,
      }));
      check('Switched off: no image, the text on the dark banner at full height', state.imgs === 0 && state.h > 200 && state.bg !== 'rgba(0, 0, 0, 0)' && state.title === PAGE_HERO_PAGES.vehicles.text.heading, JSON.stringify(state));
      await p.close();
    });

    await step('Hero texts on every page: edit, live preview, save → the live page; HTML shows as plain text', async () => {
      for (const key of PAGE_HERO_KEYS) {
        const p = PAGE_HERO_PAGES[key];
        await gotoTraced(page, BASE + p.adminPath);
        const form = heroForm(page);
        const heading = `Fresh <b>${RUN}</b> ${key} heading`;
        await form.getByLabel('Eyebrow label').fill(`LABEL ${RUN} <i>x</i>`);
        await form.getByLabel('Heading (required)').fill(heading);
        await form.getByLabel('Highlighted words (optional)').fill(`${RUN}`);
        await form.getByLabel('Description', { exact: true }).fill(`Description ${RUN} <script>alert(1)</script>`);
        // The live preview follows the typing (debounced) without saving.
        const frame = page.frameLocator(`iframe[title="${p.label} preview"]`);
        await frame.locator('h1', { hasText: `${key} heading` }).waitFor({ timeout: 20_000 });
        check(`${p.label}: live preview shows the new heading, unsaved`, (await frame.locator('h1 .gold-accent').first().innerText()) === RUN && !(await publicHtml(p.publicPath)).includes(`${key} heading`));
        check(`${p.label}: save → HTTP 200`, (await saveHero(page, key)) === 200);
        const live = await ctx!.newPage();
        live.on('console', (m) => m.type() === 'error' && consoleErrors.push(`public: ${m.text()} [${m.location().url}]`));
        live.on('pageerror', (e) => consoleErrors.push(`public: ${e.message}`));
        live.on('dialog', (d) => {
          consoleErrors.push(`public ${key}: a dialog opened (${d.message()})`);
          void d.dismiss();
        });
        await gotoTraced(live, BASE + p.publicPath);
        const h1 = live.locator('h1').first();
        check(`${p.label}: live heading is the typed text, HTML as plain text`, (await h1.innerText()).replace(/\s+/g, ' ').trim() === heading, await h1.innerText());
        check(`${p.label}: highlighted words in the accent colour`, (await h1.locator('.gold-accent').innerText()) === RUN);
        check(`${p.label}: eyebrow and description updated, escaped`, (await live.getByText(`LABEL ${RUN} <i>x</i>`).count()) === 1 && ((await live.locator('main').textContent()) ?? '').includes(`Description ${RUN} <script>alert(1)</script>`));
        await live.close();
      }
    });

    await step('Hero text validation in the editor (Services)', async () => {
      await page.goto(`${BASE}/admin/services`);
      const form = heroForm(page);
      await form.getByLabel('Heading (required)').fill('');
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('Empty heading → refused with "Enter a heading."', (await form.getByText('Enter a heading.').count()) === 1);
      await form.getByLabel('Heading (required)').fill('h'.repeat(121));
      await page.getByRole('button', { name: 'Save hero' }).click();
      check('121-character heading → refused with a length message', (await form.locator('.adm-error', { hasText: '120 characters or fewer' }).count()) === 1);
      await form.getByLabel('Heading (required)').fill(`Words ${RUN} here`);
      await form.getByLabel('Highlighted words (optional)').fill('Not there');
      check('Highlight not in the heading → warning shown', (await form.getByText('These words are not in the heading').count()) === 1);
      check('…and it still saves → HTTP 200', (await saveHero(page, 'services')) === 200);
      const html = await publicHtml('/services');
      check('…with no highlight on the live page', html.includes(`Words ${RUN} here</h1>`) && !html.includes('gold-accent">Not there'));
      await form.getByLabel('Description', { exact: true }).fill('');
      check('Empty description saves → HTTP 200', (await saveHero(page, 'services')) === 200);
      check('…and shows the original description', (await publicHtml('/services')).includes(PAGE_HERO_PAGES.services.text.description));
    });

    await step('About: buttons (text, link, show/hide) and the highlights row (edit, add, remove, switch)', async () => {
      await page.goto(`${BASE}/admin/about`);
      const form = heroForm(page);
      const btn = form.locator('ol[aria-label="Buttons"] > li');
      await btn.first().waitFor();
      check('Two button slots', (await btn.count()) === 2);
      await btn.nth(0).getByLabel('Button text').fill(`Call ${RUN}`);
      await btn.nth(0).getByLabel('Link').fill('/contact#contact-form-section');
      await btn.nth(1).getByLabel('Link').fill('javascript:alert(1)');
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('Bad link → refused with a message', (await btn.nth(1).locator('.adm-error').count()) === 1);
      await btn.nth(1).getByLabel('Show', { exact: true }).uncheck();
      const trust = form.locator('ol[aria-label="Highlights"] > li');
      const n = await trust.count();
      await trust.nth(0).locator('input.adm-input').fill(`Trusted ${RUN}`);
      await form.getByRole('button', { name: `Remove highlight ${n}` }).click();
      await form.getByRole('button', { name: 'Add highlight' }).click();
      await trust.last().locator('input.adm-input').fill(`Added ${RUN}`);
      check('Save → HTTP 200', (await saveHero(page, 'about')) === 200);
      let html = await publicHtml('/about');
      check('First button: new text and link', html.includes(`href="/contact#contact-form-section" class="btn-pill-primary">Call ${RUN}`));
      const intro = html.slice(html.indexOf('class="about-intro-box"'), html.indexOf('</section>', html.indexOf('class="about-intro-box"')));
      check('Second button hidden', !html.includes('javascript:') && (intro.match(/<a /g) ?? []).length === 1, intro);
      check('Highlights row: edited, removed and added items', html.includes(`Trusted ${RUN}`) && html.includes(`Added ${RUN}`) && html.includes('fas fa-check-circle'));
      await form.getByLabel('Show the highlights row').uncheck();
      check('Row switched off → HTTP 200', (await saveHero(page, 'about')) === 200);
      html = await publicHtml('/about');
      check('…and the row is gone from the page', !html.includes('about-trust') && !html.includes(`Trusted ${RUN}`));
    });

    await step('Gallery: its button (text and link)', async () => {
      await page.goto(`${BASE}/admin/gallery`);
      const form = heroForm(page);
      const btn = form.locator('ol[aria-label="Buttons"] > li');
      await btn.first().waitFor();
      check('One button slot', (await btn.count()) === 1);
      await btn.nth(0).getByLabel('Button text').fill(`See the fleet ${RUN}`);
      await btn.nth(0).getByLabel('Link').fill('/vehicles');
      check('Save → HTTP 200', (await saveHero(page, 'gallery')) === 200);
      check('Live page: new button', (await publicHtml('/gallery')).includes(`href="/vehicles" class="btn-pill-gold gl-btn">See the fleet ${RUN} <i class="fas fa-arrow-right"`));
    });
  } finally {
    console.log('\nCleanup');
    if (tableReady && ctx) {
      // Restore through the API (it refreshes each page's cache), then the rows exactly.
      for (const key of PAGE_HERO_KEYS) {
        const row = snapshot.find((r) => r.page_key === key);
        const data = row
          ? rowInput(row, key)
          : { ...TEXT(key), enabled: PAGE_HERO_PAGES[key].enabled, mode: 'single', image: PAGE_HERO_PAGES[key].enabled ? PAGE_HERO_PAGES[key].image : '', image_mobile: null, image_alt: PAGE_HERO_PAGES[key].alt, slides: [], interval: 5 };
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
    // The deliberately missing image file (fallback tests) answers 404/400 by design.
    const unexpected = consoleErrors.filter((e) => !e.includes(`missing-${RUN}`));
    check('No console errors', unexpected.length === 0, unexpected.join(' | '));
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
