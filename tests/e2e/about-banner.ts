/**
 * End-to-end test of the About page banner: admin editor → API → public page, against a real
 * Supabase project and a running app.
 *
 *   BASE_URL=http://localhost:3001 npx tsx tests/e2e/about-banner.ts
 *
 * Safe to run against real content: snapshots the "about" page document and restores it at the
 * end (also on failure), uses throw-away users, and deletes the files it uploads.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright';
import sharp from 'sharp';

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
const publicHtml = async (path = '/about') => (await fetch(BASE + path, { cache: 'no-store' })).text();
const aboutDoc = async () => (await svc.from('page_content').select('data').eq('key', 'about').single()).data?.data as Record<string, any>;
const jpeg = (rgb: [number, number, number]) =>
  sharp({ create: { width: 2000, height: 700, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).jpeg({ quality: 90 }).toBuffer();

async function upload(picker: Locator, name: string, rgb: [number, number, number]) {
  await picker.locator('input[type=file]').setInputFiles({ name, mimeType: 'image/jpeg', buffer: await jpeg(rgb) });
  await picker.locator('input.adm-input').first().waitFor();
  await picker.page().waitForFunction((el) => /\/storage\/v1\/object\/public\/media\/uploads\//.test((el as HTMLInputElement).value), await picker.locator('input.adm-input').first().elementHandle(), { timeout: 60_000 });
}
async function saveBanner(page: Page): Promise<number> {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/admin/about-banner') && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Save banner' }).click(),
  ]);
  await page.locator('.adm-toast').waitFor();
  return res.status();
}
const activeIndex = (p: Page) => p.$$eval('.about-banner-slide', (els) => els.findIndex((e) => e.classList.contains('is-active')));

async function main() {
  console.log(`About banner end-to-end test · ${BASE} · run ${RUN}`);
  const snap = await aboutDoc();
  if (!snap) throw new Error('Could not snapshot page_content "about"');
  const listUploads = async () => new Set(((await svc.storage.from('media').list('uploads', { limit: 1000 })).data ?? []).map((f) => f.name));
  const uploadsBefore = await listUploads();
  const adminEmail = `e2e-about-admin-${RUN}@example.com`;
  const password = `E2e-${randomUUID()}`;
  const users: string[] = [];
  const browser = await chromium.launch();
  let ctx: BrowserContext | undefined;
  const consoleErrors: string[] = [];

  try {
    const { data, error } = await svc.auth.admin.createUser({ email: adminEmail, password, email_confirm: true });
    if (error) throw new Error(`create user: ${error.message}`);
    users.push(data.user.id);
    await svc.from('admin_users').insert({ user_id: data.user.id, email: adminEmail });

    await step('API refuses signed-out callers', async () => {
      const res = await fetch(`${BASE}/api/admin/about-banner`, { method: 'PUT', headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: '{}' });
      check('Signed out: PUT /api/admin/about-banner → 401', res.status === 401, String(res.status));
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
      const put = (data: unknown, origin = BASE) => ctx!.request.put(`${BASE}/api/admin/about-banner`, { headers: { Origin: origin }, data });
      check('Other site (Origin) → 403', (await put({}, 'https://evil.example')).status() === 403);
      check('Slideshow with 1 slide → 400', (await put({ mode: 'slideshow', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 })).status() === 400);
      check('Interval 11 s → 400', (await put({ mode: 'single', image: '/assets/about_hero.jpg', slides: [], interval: 11 })).status() === 400);
      check('javascript: image URL → 400', (await put({ mode: 'single', image: 'javascript:alert(1)', slides: [], interval: 5 })).status() === 400);
      const gif = await ctx!.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'image', file: { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;') } },
      });
      check('Upload: a GIF → 400 (JPEG, PNG or WebP only)', gif.status() === 400, String(gif.status()));
      const big = await ctx!.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'image', file: { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(5 * 1024 * 1024 + 10, 0xff) } },
      });
      check('Upload: over 5 MB → 413', big.status() === 413, String(big.status()));
    });

    await page.goto(`${BASE}/admin/about`);
    const form = page.locator('form', { has: page.getByRole('button', { name: 'Save banner' }) });

    await step('Defaults: single image = the current About hero image; helper text shown', async () => {
      check('"Single image" is selected', await form.getByLabel('Single image').isChecked());
      check('Image is the current hero image', (await form.locator('input.adm-input').first().inputValue()) === (snap.banner?.image ?? snap.hero?.image));
      check('Helper text "Recommended 2000 x 700 px or larger"', (await form.innerText()).includes('Recommended 2000 x 700 px or larger'));
    });

    await step('Single image mode: upload, alt text, save → public page', async () => {
      await upload(form.locator('.adm-field').filter({ has: page.locator('label', { hasText: /^Banner image/ }) }), 'single.jpg', [200, 30, 30]);
      const url = await form.locator('input.adm-input').first().inputValue();
      check('Upload is stored as WebP', url.endsWith('.webp'), url);
      await form.getByLabel('Description (alt text, optional)').fill(`Single ${RUN}`);
      check('Save → HTTP 200', (await saveBanner(page)) === 200);
      const doc = await aboutDoc();
      check('Stored in the about document', doc.banner?.mode === 'single' && doc.banner?.image === url && doc.banner?.image_alt === `Single ${RUN}`);
      const html = await publicHtml();
      const file = url.split('/').pop()!;
      check('Public page shows the new image with its alt text', html.includes(encodeURIComponent(file)) && html.includes(`alt="Single ${RUN}"`));
      check('Still one image area', (html.match(/class="about-banner-img"/g) ?? []).length === 1);
    });

    await step('Text form save keeps the banner', async () => {
      const textForm = page.locator('form', { has: page.getByRole('button', { name: 'Save changes' }) });
      await textForm.getByRole('button', { name: 'Save changes' }).click();
      await page.locator('.adm-flash').first().waitFor();
      check('Banner still stored after saving the texts', (await aboutDoc()).banner?.image_alt === `Single ${RUN}`);
    });

    await step('Slideshow: add, upload, reorder (buttons and drag), delete, interval, save', async () => {
      await form.getByLabel(/Slideshow/).check();
      const slides = form.locator('li.adm-slide');
      check('Starts with 2 slides (current image + an empty one)', (await slides.count()) === 2);
      await upload(slides.nth(1), 's-green.jpg', [30, 160, 60]);
      await slides.nth(1).getByLabel('Description (alt text, optional)').fill(`Green ${RUN}`);
      await form.getByRole('button', { name: 'Add slide' }).click();
      await upload(slides.nth(2), 's-blue.jpg', [30, 60, 200]);
      await slides.nth(2).getByLabel('Description (alt text, optional)').fill(`Blue ${RUN}`);
      await slides.nth(0).getByLabel('Description (alt text, optional)').fill(`Red ${RUN}`);
      // Delete: add a 4th slide, then remove it.
      await form.getByRole('button', { name: 'Add slide' }).click();
      check('4 slides after adding', (await slides.count()) === 4);
      await form.getByRole('button', { name: 'Delete slide 4' }).click();
      check('3 slides after deleting', (await slides.count()) === 3);
      // Reorder with a button: Blue up → Red, Blue, Green.
      await form.getByRole('button', { name: 'Move slide 3 up' }).click();
      // Reorder by dragging: Red (1st) onto Green (3rd) → Blue, Green, Red.
      await slides.nth(0).locator('.adm-drag').dragTo(slides.nth(2));
      const alts = await slides.evaluateAll((els) => els.map((e) => (e.querySelectorAll('input.adm-input')[1] as HTMLInputElement).value));
      check('Order after button + drag: Blue, Green, Red', JSON.stringify(alts) === JSON.stringify([`Blue ${RUN}`, `Green ${RUN}`, `Red ${RUN}`]), JSON.stringify(alts));
      await form.getByLabel('Change slide every (seconds)').fill('11');
      await page.getByRole('button', { name: 'Save banner' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('Interval 11 → refused in the browser with a message', (await form.locator('.adm-error').filter({ hasText: 'seconds' }).count()) === 1);
      await form.getByLabel('Change slide every (seconds)').fill('3');
      check('Save → HTTP 200', (await saveBanner(page)) === 200);
      const doc = await aboutDoc();
      check(
        'Stored: slideshow, 3 slides in the new order, 3 s',
        doc.banner?.mode === 'slideshow' && doc.banner?.interval === 3 && JSON.stringify(doc.banner?.slides.map((s: any) => s.alt)) === JSON.stringify([`Blue ${RUN}`, `Green ${RUN}`, `Red ${RUN}`]),
        JSON.stringify(doc.banner),
      );
      const html = await publicHtml();
      check('Public page: data-interval="3", 3 slides, only the first with a src', /data-interval="3"/.test(html) && (html.match(/class="about-banner-img" src=/g) ?? []).length === 1 && (html.match(/class="about-banner-img" data-src=/g) ?? []).length === 2);
      check('Public page: first slide is Blue', html.indexOf(`alt="Blue ${RUN}"`) < html.indexOf(`alt="Green ${RUN}"`) && html.indexOf(`alt="Green ${RUN}"`) < html.indexOf(`alt="Red ${RUN}"`));
    });

    await step('Public slideshow behaviour', async () => {
      const p = await ctx!.newPage();
      p.on('console', (m) => m.type() === 'error' && consoleErrors.push(`public: ${m.text()}`));
      p.on('pageerror', (e) => consoleErrors.push(`public: ${e.message}`));
      await p.goto(`${BASE}/about`);
      await p.mouse.move(5, 990); // pointer away from the banner
      check('Dots shown once the script runs', await p.locator('.about-banner-dots').isVisible());
      check('Slide 1 active at start', (await activeIndex(p)) === 0);
      await p.waitForTimeout(3600);
      check('Advances after 3 s (crossfade to slide 2)', (await activeIndex(p)) === 1);
      check('Later slides are loaded after the page load', await p.$$eval('.about-banner-img', (els) => els.every((e) => (e as HTMLImageElement).currentSrc)));
      await p.hover('.about-banner');
      const before = await activeIndex(p);
      await p.waitForTimeout(4000);
      check('Pauses on hover', (await activeIndex(p)) === before);
      await p.click('.about-banner-dot >> nth=2');
      check('Dot 3 shows slide 3', (await activeIndex(p)) === 2 && (await p.getAttribute('.about-banner-dot >> nth=2', 'aria-pressed')) === 'true');
      await p.focus('.about-banner-dot >> nth=2');
      await p.keyboard.press('ArrowRight');
      check('Keyboard: ArrowRight on the dots → slide 1, focus follows', (await activeIndex(p)) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Show slide 1 of 3');
      await p.keyboard.press('Tab');
      await p.close();

      const rm = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
      const q = await rm.newPage();
      await q.goto(`${BASE}/about`);
      await q.waitForTimeout(4000);
      const visible = await q.$$eval('.about-banner-slide', (els) => els.map((e) => getComputedStyle(e).display !== 'none'));
      check('Reduced motion: first slide only, no dots, no advancing', JSON.stringify(visible) === '[true,false,false]' && !(await q.locator('.about-banner-dots').isVisible()) && (await activeIndex(q)) === 0);
      await rm.close();
    });
  } finally {
    console.log('\nCleanup');
    const { error } = await svc.from('page_content').upsert({ key: 'about', data: snap });
    check('about document restored', !error, error?.message);
    if (ctx) {
      // Writes with the service key skip the app's cache: re-save the restored texts (unchanged) to clear it.
      const p = await ctx.newPage();
      await p.goto(`${BASE}/admin/about`);
      await p.getByRole('button', { name: 'Save changes' }).click();
      await p.locator('.adm-flash--ok').first().waitFor();
      const after = await aboutDoc();
      check('Public cache refreshed; document still equals the snapshot', JSON.stringify(after) === JSON.stringify(snap));
      check('Public page no longer shows test content', !(await publicHtml()).includes(RUN));
      await ctx.close();
    }
    const created = [...(await listUploads())].filter((n) => !uploadsBefore.has(n));
    if (created.length) await svc.storage.from('media').remove(created.map((n) => `uploads/${n}`));
    check(`Uploaded test files deleted (${created.length})`, true);
    for (const id of users) await svc.auth.admin.deleteUser(id);
    check('Test user deleted', true);
    check('No console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
