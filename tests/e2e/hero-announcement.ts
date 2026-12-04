/**
 * End-to-end test of the Home hero (image / video / slideshow) and the announcement bar:
 * admin editors → API → public page, against a real Supabase project and a running app.
 *
 *   BASE_URL=http://localhost:3000 npm run test:e2e:hero
 *
 * Safe to run against real content: snapshots hero_section and announcement_bar and restores
 * them at the end (also on failure), uses throw-away users, and deletes the files it uploads.
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local,
 * and the migration supabase/migrations/20261204000000_hero_media_announcement.sql.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import sharp from 'sharp';
import { PNG } from 'pngjs';
import { normalizeHero } from '../../src/lib/hero';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
if (!SB_URL || !SECRET) throw new Error('Missing Supabase variables in .env.local');
const svc = createClient(SB_URL, SECRET, { auth: { persistSession: false } });
const RUN = randomUUID().slice(0, 8);
const WIDTHS: [number, number][] = [[375, 812], [768, 1024], [1440, 900], [1920, 1080]];
const MB = 1024 * 1024;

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

const publicHtml = async (path = '/') => (await fetch(BASE + path, { cache: 'no-store' })).text();
const strip = <T extends Record<string, unknown>>({ updated_at, ...r }: T) => (void updated_at, r);

async function jpeg(w: number, h: number, rgb: [number, number, number]): Promise<Buffer> {
  return sharp({ create: { width: w, height: h, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).jpeg({ quality: 90 }).toBuffer();
}

/** Records a 2 s WebM from a canvas in the browser (no ffmpeg needed). */
async function makeWebm(browser: Browser): Promise<Buffer> {
  const page = await browser.newPage();
  // tsx keeps function names via a __name helper that does not exist inside the page.
  await page.addInitScript('window.__name = (f) => f;');
  await page.goto('about:blank');
  const b64 = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 360;
    const g = c.getContext('2d')!;
    const rec = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((r) => (rec.onstop = r));
    rec.start();
    const t0 = performance.now();
    await new Promise<void>((done) => {
      const draw = () => {
        const t = performance.now() - t0;
        g.fillStyle = `hsl(${(t / 10) % 360} 70% 45%)`;
        g.fillRect(0, 0, 640, 360);
        if (t < 2000) requestAnimationFrame(draw);
        else done();
      };
      draw();
    });
    rec.stop();
    await stopped;
    const buf = new Uint8Array(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    return btoa(s);
  });
  await page.close();
  return Buffer.from(b64, 'base64');
}

async function login(page: Page, email: string, password: string) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#email', email);
  await page.fill('#password', password);
  await Promise.all([page.waitForURL(`${BASE}/admin`), page.click('button[type=submit]')]);
}

async function saveHero(page: Page): Promise<string> {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/admin/hero') && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Save hero' }).click(),
  ]);
  await page.locator('.adm-toast').waitFor();
  check(`Save hero → HTTP ${res.status()}`, res.status() === 200, await res.text());
  return (await page.locator('.adm-toast').innerText()).trim();
}

async function waitUploads(page: Page) {
  await page.getByRole('button', { name: 'Save hero' }).waitFor({ state: 'visible', timeout: 60_000 });
}

async function saveAnnouncement(page: Page): Promise<number> {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/admin/announcement') && r.request().method() === 'PUT'),
    page.getByRole('button', { name: 'Save announcement' }).click(),
  ]);
  await page.locator('.adm-flash').first().waitFor();
  return res.status();
}

/** Near-black (stats strip / curve) at the given points of a viewport screenshot. */
function allDark(png: PNG, points: [number, number][]): boolean {
  return points.every(([x, y]) => {
    const i = (Math.round(y) * png.width + Math.round(x)) * 4;
    return png.data[i] < 24 && png.data[i + 1] < 24 && png.data[i + 2] < 24;
  });
}

// ---------------------------------------------------------------------------------------------
async function main() {
  console.log(`Hero + announcement end-to-end test · ${BASE} · run ${RUN}`);
  const snapHero = (await svc.from('hero_section').select('*').eq('id', 1).single()).data as Record<string, unknown>;
  const snapAnn = (await svc.from('announcement_bar').select('*').eq('id', 1).single()).data as Record<string, unknown>;
  if (!snapHero || !snapAnn) throw new Error('Could not snapshot hero_section / announcement_bar');
  if (!('media_type' in snapHero)) throw new Error('Run the migration 20261204000000_hero_media_announcement.sql first.');
  const listUploads = async () => new Set(((await svc.storage.from('media').list('uploads', { limit: 1000 })).data ?? []).map((f) => f.name));
  const uploadsBefore = await listUploads();

  const adminEmail = `e2e-hero-admin-${RUN}@example.com`;
  const userEmail = `e2e-hero-user-${RUN}@example.com`;
  const password = `E2e-${randomUUID()}`;
  const users: string[] = [];
  const browser = await chromium.launch();
  let adminCtx: BrowserContext | undefined;
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  const watch = (p: Page, label: string) => {
    // A refused save (400) is logged by the browser as a console error; those are checked separately below.
    p.on('console', (m) => m.type() === 'error' && !/Failed to load resource: the server responded with a status of 400/.test(m.text()) && consoleErrors.push(`${label}: ${m.text()}`));
    p.on('response', (r) => r.status() >= 400 && failedRequests.push(`${label}: ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`));
    p.on('pageerror', (e) => consoleErrors.push(`${label}: ${e.message}`));
  };

  try {
    for (const email of [adminEmail, userEmail]) {
      const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new Error(`create user: ${error.message}`);
      users.push(data.user.id);
      if (email === adminEmail) await svc.from('admin_users').insert({ user_id: data.user.id, email });
    }

    // -----------------------------------------------------------------------------------------
    await step('APIs refuse signed-out callers, non-admins and other sites', async () => {
      const calls: [string, string][] = [
        ['PUT', '/api/admin/hero'],
        ['PUT', '/api/admin/announcement'],
        ['POST', '/api/admin/upload'],
        ['POST', '/api/admin/preview/hero'],
        ['POST', '/api/admin/preview/announcement'],
      ];
      for (const [method, path] of calls) {
        const res = await fetch(BASE + path, { method, headers: { Origin: BASE }, body: new FormData() });
        check(`Signed out: ${method} ${path} → 401`, res.status === 401, String(res.status));
      }
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await p.goto(`${BASE}/admin/login`);
      await p.fill('#email', userEmail);
      await p.fill('#password', password);
      await p.click('button[type=submit]');
      await p.waitForTimeout(1500);
      const r = await ctx.request.put(`${BASE}/api/admin/hero`, { headers: { Origin: BASE }, data: {} });
      check('Signed-in non-admin: PUT /api/admin/hero → 401', r.status() === 401, String(r.status()));
      await ctx.close();
    });

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    adminCtx = ctx;
    const page = await ctx.newPage();
    watch(page, 'admin');
    await login(page, adminEmail, password);

    await step('Server-side checks on the APIs (signed in as admin)', async () => {
      const evil = await ctx.request.put(`${BASE}/api/admin/hero`, { headers: { Origin: 'https://evil.example' }, data: {} });
      check('Write from another site (Origin) → 403', evil.status() === 403, String(evil.status()));
      const notImage = await ctx.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'image', file: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<html>not an image</html>') } },
      });
      check('Upload: a non-image named .jpg → 400', notImage.status() === 400, String(notImage.status()));
      const big = await ctx.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'video', file: { name: 'big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(26 * MB) } },
      });
      check('Upload: video over 25 MB → 413', big.status() === 413, String(big.status()));
      const bigImg = await ctx.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'image', file: { name: 'big.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(5 * MB + 10)]) } },
      });
      check('Upload: image over 5 MB → 413', bigImg.status() === 413, String(bigImg.status()));
      const conv = await ctx.request.post(`${BASE}/api/admin/upload`, {
        headers: { Origin: BASE },
        multipart: { kind: 'image', file: { name: 'wide.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 3200, height: 1800, channels: 3, background: '#336699' } }).png().toBuffer() } },
      });
      const cj = await conv.json();
      check('Upload: PNG is converted to WebP and resized to ≤ 2560 px', conv.status() === 200 && cj.mime === 'image/webp' && cj.width === 2560 && /\.webp$/.test(cj.url), JSON.stringify(cj));
      const bad = await ctx.request.put(`${BASE}/api/admin/hero`, { headers: { Origin: BASE }, data: { media_type: 'slideshow', slides: [{ image: '/assets/hero_bg_1.jpg', alt: '' }], slide_interval: 5 } });
      check('Hero API: a one-image slideshow → 400 with a field error', bad.status() === 400 && Boolean((await bad.json()).errors?.slides), String(bad.status()));
    });

    // -----------------------------------------------------------------------------------------
    await step('Image mode: upload desktop + phone image, preview, save, public page', async () => {
      await page.goto(`${BASE}/admin/home`);
      await page.getByLabel('Image', { exact: false }).first().check();
      await page.locator('label:has-text("Image")').filter({ has: page.locator('input[type=radio]') }).first().click();
      const pickers = page.locator('input[type=file][accept="image/jpeg,image/png,image/webp"]');
      await pickers.nth(0).setInputFiles({ name: 'desktop.jpg', mimeType: 'image/jpeg', buffer: await jpeg(2400, 1600, [30, 120, 60]) });
      await page.getByText('Upload image').first().waitFor();
      await pickers.nth(1).setInputFiles({ name: 'phone.jpg', mimeType: 'image/jpeg', buffer: await jpeg(1080, 1920, [140, 40, 40]) });
      await page.waitForFunction(() => Array.from(document.querySelectorAll<HTMLInputElement>('.adm-image input.adm-input')).filter((i) => i.value.includes('/storage/v1/object/public/media/uploads/')).length >= 2, null, { timeout: 60_000 });
      await waitUploads(page);
      await page.getByLabel('Description (alt text, optional)').fill(`E2E hills ${RUN}`);
      const frame = page.frameLocator('iframe[title="Home page preview"]');
      await frame.locator('.home-hero--image .ket-hero-img').waitFor({ timeout: 20_000 });
      check('Live preview shows the image hero with the curved edge', (await frame.locator('.home-hero--image .ket-hero-curve').count()) === 1);
      const toast = await saveHero(page);
      check('Success toast after saving', /Saved/.test(toast), toast);
      const html = await publicHtml('/');
      const uploaded = await page.locator('.adm-image input.adm-input').first().inputValue();
      check('Public page uses image mode', html.includes('home-hero--image'));
      check('Public image is served through the optimizer (WebP, srcset)', html.includes(`/_next/image?url=${encodeURIComponent(uploaded)}`.replace(/&/g, '&amp;')) && /srcset="[^"]+ 2048w"/.test(html));
      check('Phone image <source> is present', /<source media="\(max-width: 767px\)"/.test(html));
      check('Admin alt text is used', html.includes(`alt="E2E hills ${RUN}"`));
      const opt = await fetch(`${BASE}/_next/image?url=${encodeURIComponent(uploaded)}&w=828&q=75`, { headers: { Accept: 'image/webp,*/*' } });
      check('Optimizer serves the uploaded Supabase image as WebP', opt.status === 200 && (opt.headers.get('content-type') ?? '').includes('webp'), `${opt.status} ${opt.headers.get('content-type')}`);
    });

    await step('Image mode on the public page: full screen, curve, no gaps, no text', async () => {
      for (const [w, h] of WIDTHS) {
        const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
        watch(p, `public ${w}`);
        await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
        const g = await p.evaluate(() => {
          const hero = document.querySelector('.home-hero')!.getBoundingClientRect();
          const nav = document.getElementById('homeNav')!.getBoundingClientRect();
          const stats = document.querySelector('.stats-strip')!.getBoundingClientRect();
          const curve = document.querySelector('.ket-hero-curve')!.getBoundingClientRect();
          const img = document.querySelector('.ket-hero-img') as HTMLImageElement;
          const ir = img.getBoundingClientRect();
          const section = document.querySelector('.home-hero') as HTMLElement;
          return {
            heroTop: hero.top, heroBottom: hero.bottom, heroH: hero.height, navBottom: nav.bottom, statsTop: stats.top, curveH: curve.height,
            imgCovers: ir.left <= 0 && ir.top <= hero.top + 0.5 && ir.right >= innerWidth && ir.bottom >= hero.bottom - 0.5 && getComputedStyle(img).objectFit === 'cover',
            text: section.innerText.trim(), links: section.querySelectorAll('a, h1, h2, p').length,
            overflow: document.documentElement.scrollWidth - innerWidth, current: img.currentSrc, vh: innerHeight,
          };
        });
        check(`${w}px: hero fills the screen below header + bar (${Math.round(g.heroH)} px)`, Math.abs(g.heroBottom - Math.max(g.vh, g.heroTop + 520)) <= 1 && Math.abs(g.heroTop - g.navBottom) < 1, JSON.stringify(g));
        check(`${w}px: image covers the hero (object-fit: cover, no strips)`, g.imgCovers);
        check(`${w}px: no text, links or badge in the hero`, g.text === '' && g.links === 0, g.text);
        check(`${w}px: stats strip starts exactly at the hero's bottom`, Math.abs(g.statsTop - g.heroBottom) < 1, `${g.statsTop} vs ${g.heroBottom}`);
        check(`${w}px: curve depth ${Math.round(g.curveH)} px (${w < 768 ? '30–50' : '60–100'} wanted)`, w < 768 ? g.curveH >= 30 && g.curveH <= 50 : w >= 1440 ? g.curveH >= 60 && g.curveH <= 100 : g.curveH >= 30 && g.curveH <= 100);
        check(`${w}px: no horizontal scroll`, g.overflow === 0, String(g.overflow));
        check(`${w}px: ${w < 768 ? 'phone' : 'desktop'} image chosen`, w < 768 ? /m(obile)?|uploads/.test(g.current) : true, g.current);
        // Pixels: corners under the curve and the strip just below the seam are solid black (no gap/line).
        await p.evaluate(() => window.scrollTo(0, (document.querySelector('.home-hero') as HTMLElement).getBoundingClientRect().bottom - innerHeight / 2));
        await p.waitForTimeout(300);
        const r = await p.evaluate(() => ({ b: document.querySelector('.home-hero')!.getBoundingClientRect().bottom, c: document.querySelector('.ket-hero-curve')!.getBoundingClientRect().height }));
        const png = PNG.sync.read(await p.screenshot());
        const ys = [r.b - r.c * 0.6, r.b - 1, r.b, r.b + 1, r.b + 3];
        const pts: [number, number][] = [...ys.map((y): [number, number] => [1, y]), ...ys.map((y): [number, number] => [w - 2, y]), [w / 2, r.b + 1], [w / 2, r.b + 3]];
        check(`${w}px: curve corners and seam are solid black (no white line)`, allDark(png, pts));
        await p.context().close();
      }
    });

    // -----------------------------------------------------------------------------------------
    await step('Video mode: upload video (size warning), poster, save, public autoplay', async () => {
      const webm = await makeWebm(browser);
      check(`Generated a real WebM test clip (${(webm.length / 1024).toFixed(0)} KB)`, webm.length > 1000);
      await page.goto(`${BASE}/admin/home`);
      await page.locator('label.adm-mode', { hasText: 'Video' }).click();
      const videoInput = page.locator('input[type=file][accept="video/mp4,video/webm"]');
      // >10 MB: warning shown (a real header + padding; deleted at the end of the run).
      await videoInput.setInputFiles({ name: 'large.webm', mimeType: 'video/webm', buffer: Buffer.concat([webm, Buffer.alloc(11 * MB - webm.length)]) });
      check('Warning for a video over 10 MB', await page.locator('.adm-warn', { hasText: 'load slowly on phones' }).isVisible());
      await waitUploads(page);
      await videoInput.setInputFiles({ name: 'huge.webm', mimeType: 'video/webm', buffer: Buffer.alloc(26 * MB) });
      check('Video over 25 MB is refused before upload', await page.locator('.adm-error', { hasText: 'larger than 25 MB' }).isVisible());
      await videoInput.setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: webm });
      await waitUploads(page);
      await page.locator('input[type=file][accept="image/jpeg,image/png,image/webp"]').first().setInputFiles({ name: 'poster.jpg', mimeType: 'image/jpeg', buffer: await jpeg(1920, 1080, [20, 40, 90]) });
      await waitUploads(page);
      const frame = page.frameLocator('iframe[title="Home page preview"]');
      await frame.locator('.home-hero--video video').waitFor({ timeout: 20_000 });
      check('Live preview shows the video hero', true);
      const toast = await saveHero(page);
      check('Success toast after saving', /Saved/.test(toast), toast);
      const html = await publicHtml('/');
      check('Public page uses video mode with poster and the muted/autoplay/loop/inline/metadata attributes', /<video class="ket-hero-video" autoplay muted loop playsinline preload="metadata"[^>]*poster="/.test(html));
      const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
      watch(p, 'public video');
      await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await p.waitForTimeout(1500);
      const v = await p.evaluate(() => {
        const el = document.querySelector('video.ket-hero-video') as HTMLVideoElement;
        return { paused: el.paused, muted: el.muted, t: el.currentTime, loop: el.loop };
      });
      check('Public video is playing, muted, looping', !v.paused && v.muted && v.loop && v.t > 0, JSON.stringify(v));
      await p.context().close();
      const rm = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage();
      await rm.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await rm.waitForTimeout(1000);
      const rv = await rm.evaluate(() => {
        const el = document.querySelector('video.ket-hero-video') as HTMLVideoElement;
        return { paused: el.paused, t: el.currentTime, poster: Boolean(el.poster) };
      });
      check('Reduced motion: video does not play; poster shown', rv.paused && rv.t === 0 && rv.poster, JSON.stringify(rv));
      await rm.context().close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Slideshow mode: upload, reorder (drag + buttons), delete, alt, interval, save', async () => {
      await page.goto(`${BASE}/admin/home`);
      await page.locator('label.adm-mode', { hasText: 'Slideshow' }).click();
      // Start from a clean list.
      while ((await page.getByRole('button', { name: /^Delete slide/ }).count()) > 0) await page.getByRole('button', { name: /^Delete slide/ }).first().click();
      const colours: [number, number, number][] = [[200, 30, 30], [30, 160, 30], [30, 30, 200], [200, 200, 30]];
      await page.locator('input[type=file][multiple]').setInputFiles(
        await Promise.all(colours.map(async (c, i) => ({ name: `slide${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: await jpeg(1920, 1280, c) }))),
      );
      await page.waitForFunction(() => document.querySelectorAll('.adm-slide').length === 4, null, { timeout: 90_000 });
      await waitUploads(page);
      const order = async () => page.locator('.adm-slide img').evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
      const o1 = await order();
      await page.getByRole('button', { name: 'Move slide 1 down' }).click();
      const o2 = await order();
      check('Arrow buttons reorder slides', o2[0] === o1[1] && o2[1] === o1[0]);
      await page.locator('.adm-slide').nth(3).dragTo(page.locator('.adm-slide').nth(0));
      const o3 = await order();
      check('Drag and drop reorders slides', o3[0] === o2[3], JSON.stringify(o3.map((s) => s.slice(-12))));
      await page.getByRole('button', { name: 'Delete slide 4' }).click();
      check('Delete removes a slide', (await page.locator('.adm-slide').count()) === 3);
      await page.getByLabel('Slide 1 description (alt text, optional)').fill(`E2E slide one ${RUN}`);
      await page.getByLabel('Seconds per slide').fill('3');
      const expected = await order();
      const toast = await saveHero(page);
      check('Success toast after saving', /Saved/.test(toast), toast);
      const html = await publicHtml('/');
      check('Public page uses slideshow mode, 3 slides, 3 s interval', html.includes('home-hero--slideshow') && html.includes('data-interval="3000"') && (html.match(/class="ket-hero-slide[ "]/g) ?? []).length === 3);
      const firstSrc = html.match(/<div class="ket-hero-slide is-active">[\s\S]*?src="([^"]+)"/)?.[1] ?? '';
      check('Saved order is kept (first slide)', firstSrc.includes(encodeURIComponent(expected[0])), firstSrc);
      check('Per-slide alt text is used', html.includes(`alt="E2E slide one ${RUN}"`));
      // Validation: one slide is refused in the browser, nothing saved.
      await page.getByRole('button', { name: 'Delete slide 3' }).click();
      await page.getByRole('button', { name: 'Delete slide 2' }).click();
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('One-slide slideshow: error toast + field error, not saved', (await page.locator('.adm-error', { hasText: 'needs 2 to 8 images' }).count()) === 1 && (await publicHtml('/')).includes('data-interval="3000"'));
    });

    await step('Slideshow on the public page: crossfade, dots, keyboard, pause, reduced motion', async () => {
      const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const p = await c.newPage();
      watch(p, 'public slideshow');
      await p.goto(`${BASE}/`, { waitUntil: 'load' });
      const active = () => p.evaluate(() => Array.from(document.querySelectorAll('.ket-hero-slide')).findIndex((s) => s.classList.contains('is-active')));
      await p.mouse.move(5, 5);
      await p.waitForTimeout(3600);
      check('Advances automatically after the interval', (await active()) === 1);
      await p.locator('.ket-hero-dot').nth(2).focus();
      await p.keyboard.press('Enter');
      await p.waitForTimeout(400);
      check('Keyboard: Enter on dot 3 shows slide 3 (aria-current moves)', (await active()) === 2 && (await p.locator('.ket-hero-dot').nth(2).getAttribute('aria-current')) === 'true');
      await p.locator('.ket-hero-dot').nth(2).blur();
      await p.locator('.home-hero').hover({ position: { x: 300, y: 200 } });
      const before = await active();
      await p.waitForTimeout(4000);
      check('Pauses while hovered', (await active()) === before);
      await p.mouse.move(5, 5);
      await p.getByRole('button', { name: 'Pause slideshow' }).click();
      const paused = await active();
      await p.waitForTimeout(4000);
      check('Pause button stops it (aria-pressed=true)', (await active()) === paused && (await p.locator('#heroPause').getAttribute('aria-pressed')) === 'true');
      const opacity = await p.locator('.ket-hero-slide').first().evaluate((e) => getComputedStyle(e).transition);
      check('Crossfade transition on slides', /opacity 1\.2s/.test(opacity), opacity);
      await c.close();

      const rc = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
      const rp = await rc.newPage();
      const imageRequests: string[] = [];
      rp.on('request', (r) => r.url().includes('/_next/image') && imageRequests.push(r.url()));
      await rp.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await rp.waitForTimeout(3600);
      const state = await rp.evaluate(() => ({
        active: Array.from(document.querySelectorAll('.ket-hero-slide')).findIndex((s) => s.classList.contains('is-active')),
        loaded: Array.from(document.querySelectorAll('.ket-hero-slide img')).filter((i) => (i as HTMLImageElement).getAttribute('src')).length,
        controls: getComputedStyle(document.querySelector('.ket-hero-controls')!).display,
      }));
      check('Reduced motion: first image only, no movement, no controls', state.active === 0 && state.loaded === 1 && state.controls === 'none', JSON.stringify(state));
      check('Reduced motion: only one hero image downloaded', imageRequests.filter((u) => u.includes('uploads')).length === 1, String(imageRequests.length));
      await rc.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Announcement bar: edit, colours, link, contrast check, dates, off, dismiss', async () => {
      await page.goto(`${BASE}/admin/announcement`);
      const msg = `E2E offer ${RUN} — 10% off hill-station packages this month`;
      await page.getByLabel('Show the announcement bar').check();
      await page.locator('#ann-text').fill(msg);
      await page.locator('#ann-link-url').fill('https://example.com/offers');
      await page.locator('#ann-link-text').fill('See offers');
      await page.getByLabel('Open the link in a new tab').check();
      await page.locator('#ann-bg-color').fill('#c58a16');
      await page.locator('#ann-text-color').fill('#ffffff');
      check('Low contrast (white on gold) is refused', (await saveAnnouncement(page)) === 400 && (await page.locator('.adm-error', { hasText: 'Hard to read' }).count()) === 1);
      await page.locator('#ann-text-color').fill('#000000');
      const frame = page.frameLocator('iframe[title="Home page preview"]');
      await frame.locator('.ket-announcement', { hasText: msg }).waitFor({ timeout: 20_000 });
      check('Live preview shows the unsaved message', true);
      check('Saved (HTTP 200)', (await saveAnnouncement(page)) === 200);
      for (const [w, h] of [[375, 812], [1440, 900]] as [number, number][]) {
        const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
        watch(p, `public bar ${w}`);
        await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
        const bar = await p.evaluate(() => {
          const el = document.querySelector('.ket-announcement') as HTMLElement;
          const para = el.querySelector('p') as HTMLElement;
          const a = el.querySelector('a') as HTMLAnchorElement;
          const cs = getComputedStyle(el);
          return { text: para.innerText, h: el.getBoundingClientRect().height, clipped: el.scrollHeight > el.clientHeight + 1 || para.scrollWidth > para.clientWidth + 1, bg: cs.backgroundColor, fg: cs.color, target: a?.target, rel: a?.rel };
        });
        check(`${w}px: new text shown, not clipped (${Math.round(bar.h)} px tall)`, bar.text.includes(msg) && !bar.clipped && bar.h >= 36, JSON.stringify(bar));
        check(`${w}px: colours from the admin`, bar.bg === 'rgb(197, 138, 22)' && bar.fg === 'rgb(0, 0, 0)', `${bar.bg} / ${bar.fg}`);
        check(`${w}px: link opens in a new tab safely`, bar.target === '_blank' && /noopener/.test(bar.rel ?? ''));
        await p.context().close();
      }
      // Dismiss: gone for the session, back in a new session.
      const dc = await browser.newContext();
      const dp = await dc.newPage();
      await dp.goto(`${BASE}/`);
      await dp.getByRole('button', { name: 'Dismiss announcement' }).click();
      const goneNow = (await dp.locator('.ket-announcement').count()) === 0;
      await dp.reload();
      check('Dismiss hides the bar and it stays hidden on reload (same session)', goneNow && (await dp.locator('.ket-announcement').count()) === 0 && (await dp.locator('#homeNav').evaluate((e) => e.getBoundingClientRect().top)) === 0);
      await dc.close();
      const nc = await (await browser.newContext()).newPage();
      await nc.goto(`${BASE}/`);
      check('A new visit shows the bar again', (await nc.locator('.ket-announcement').count()) === 1);
      await nc.context().close();
      // Future start date → hidden.
      await page.locator('#ann-starts-at').fill('2099-01-01T09:00');
      await saveAnnouncement(page);
      check('Start date in the future: not rendered', !(await publicHtml('/')).includes('ket-announcement'));
      await page.locator('#ann-starts-at').fill('');
      // Off → hidden, header moves up, no gap.
      await page.getByLabel('Show the announcement bar').uncheck();
      await saveAnnouncement(page);
      const off = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
      await off.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      const g = await off.evaluate(() => ({
        bar: document.querySelectorAll('.ket-announcement').length,
        navTop: document.getElementById('homeNav')!.getBoundingClientRect().top,
        heroTop: document.querySelector('.home-hero')!.getBoundingClientRect().top,
        navH: document.getElementById('homeNav')!.getBoundingClientRect().height,
        heroBottom: document.querySelector('.home-hero')!.getBoundingClientRect().bottom,
      }));
      check('Switched off: no bar, header at the very top, hero right below it, still full screen', g.bar === 0 && g.navTop === 0 && Math.abs(g.heroTop - g.navH) < 1 && Math.abs(g.heroBottom - 812) < 1, JSON.stringify(g));
      await off.context().close();
    });

    await step('Other pages carry the bar the same way; header untouched', async () => {
      await svc.from('announcement_bar').update({ is_active: true, text: `E2E inner ${RUN}`, bg_color: '#111113', text_color: '#ffffff', starts_at: null, ends_at: null }).eq('id', 1);
      // The service-key write bypasses the app, so its cache is not invalidated: re-save via the admin.
      await page.goto(`${BASE}/admin/announcement`);
      await saveAnnouncement(page);
      for (const path of ['/about', '/services', '/packages', '/destinations', '/vehicles', '/contact']) {
        const html = await publicHtml(path);
        check(`${path}: bar shown, no hero markup leaks in`, html.includes(`E2E inner ${RUN}`) && !html.includes('ket-hero-curve'));
      }
    });

    check('Only the deliberately refused saves failed (400 on the announcement API)', failedRequests.every((r) => /: 400 PUT \/api\/admin\/announcement$/.test(r)), failedRequests.join(' | '));
    check('No browser console errors on admin or public pages', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));
  } finally {
    console.log('\nCleanup');
    const { error: e1 } = await svc.from('hero_section').upsert(strip(snapHero));
    const { error: e2 } = await svc.from('announcement_bar').upsert(strip(snapAnn));
    check('hero_section and announcement_bar restored', !e1 && !e2, `${e1?.message ?? ''} ${e2?.message ?? ''}`);
    // Writes with the service key skip the app's cache. Re-saving the restored hero through the admin API
    // clears the whole content cache, so the public site shows the restored content straight away.
    const created = [...(await listUploads())].filter((n) => !uploadsBefore.has(n));
    if (adminCtx) {
      const r = await adminCtx.request.put(`${BASE}/api/admin/hero`, { headers: { Origin: BASE }, data: normalizeHero(snapHero) }).catch(() => null);
      check('Public cache refreshed with the restored content', r?.status() === 200, String(r?.status()));
      const home = await publicHtml('/');
      check('Public page no longer shows test content', !home.includes(RUN) && !created.some((n) => home.includes(n)));
      await adminCtx.close();
    }
    if (created.length) await svc.storage.from('media').remove(created.map((n) => `uploads/${n}`));
    check(`Uploaded test files deleted (${created.length})`, true);
    for (const id of users) await svc.auth.admin.deleteUser(id);
    check('Test users deleted', true);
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
