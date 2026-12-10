/**
 * End-to-end test of the public Gallery page against a real Supabase project and a running
 * production build.
 *
 *   BASE_URL=http://localhost:3000 npx tsx tests/e2e/gallery.ts
 *
 * Adds one test photo and one throw-away admin, both removed at the end (also on failure); the
 * existing photos are not touched. Layout cases the live gallery does not have (square, panorama,
 * more than 24 photos, a single photo, a broken file) are rendered from made-up content.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type Page } from 'playwright';
import { seedContent } from '../../src/content/seed-data';
import type { GalleryItem } from '../../src/content/types';
import { renderGallery } from '../../src/views/pages/gallery';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const svc = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const RUN = randomUUID().slice(0, 8);
const WIDTHS: [number, number][] = [
  [375, 2],
  [768, 2],
  [1024, 3],
  [1440, 4],
  [1920, 4],
];

let failures = 0;
function check(name: string, ok: boolean, detail: unknown = '') {
  if (!ok) failures++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail !== '' ? ` — ${JSON.stringify(detail)}` : ''}`);
}

/** Loads every lazy photo, then measures the grid. */
async function measure(page: Page) {
  return page.evaluate(async () => {
    for (const i of document.querySelectorAll<HTMLImageElement>('.gl-img')) i.loading = 'eager';
    const shown = [...document.querySelectorAll<HTMLElement>('.gl-tile')].filter((t) => !t.hidden);
    await Promise.all(shown.map((t) => t.querySelector('img')!.decode().catch(() => {})));
    const boxes = [...document.querySelectorAll<HTMLElement>('.gl-title-cell, .gl-tile')].filter((t) => !t.hidden).map((t) => t.getBoundingClientRect());
    const overlaps = boxes.filter((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length;
    const gaps = boxes.flatMap((a) => {
      const below = boxes.filter((b) => b.top >= a.bottom - 1 && b.left < a.right - 1 && a.left < b.right - 1).map((b) => b.top - a.bottom);
      return below.length ? [Math.min(...below)] : [];
    });
    const title = document.querySelector<HTMLElement>('.gl-title-cell')!;
    return {
      cropped: shown
        .map((t) => {
          const img = t.querySelector('img')!;
          const r = t.getBoundingClientRect();
          return Math.abs(r.width / r.height / (img.naturalWidth / img.naturalHeight) - 1);
        })
        .filter((d) => !(d < 0.015)),
      columns: new Set(shown.map((t) => Math.round(t.getBoundingClientRect().left))).size,
      overlaps,
      gaps: [Math.min(...gaps), Math.max(...gaps)].map((g) => Math.round(g * 10) / 10),
      titleFits: title.scrollHeight <= title.clientHeight + 1,
      sideways: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

async function viewer(page: Page) {
  // The photo on show: the one that is fading in.
  await page.locator('.gl-box-img.is-in').last().waitFor();
  await page.waitForTimeout(300);
  return page.evaluate(() => {
    const img = document.querySelector<HTMLImageElement>('.gl-box-img.is-in')!;
    const r = img.getBoundingClientRect();
    return {
      count: document.querySelector('.gl-box-count')!.textContent,
      caption: document.querySelector('.gl-box-caption')!.textContent,
      src: img.getAttribute('src'),
      whole: Math.abs(r.width / r.height / (img.naturalWidth / img.naturalHeight) - 1) < 0.015 && r.width <= innerWidth * 0.9 + 1 && r.height <= innerHeight * 0.85 + 1,
      notEnlarged: r.width <= img.naturalWidth + 1,
      images: document.querySelectorAll('.gl-box-img').length,
    };
  });
}
const isOpen = (page: Page) => page.evaluate(() => Boolean(document.querySelector('.gl-box.is-open')));

async function main() {
  const browser = await chromium.launch();
  const errors: string[] = [];
  const newPage = async (width: number, options = {}) => {
    const ctx = await browser.newContext({ baseURL: BASE, viewport: { width, height: 900 }, ...options });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    return page;
  };
  /** Serves made-up content at /gallery. */
  const fake = async (page: Page, gallery: GalleryItem[]) => {
    await page.route('**/gallery', (r) => r.fulfill({ contentType: 'text/html', body: renderGallery({ ...seedContent, gallery }) }));
    await page.goto('/gallery', { waitUntil: 'load' });
  };
  const { data: before } = await svc.from('gallery_items').select('*').order('id');
  const published = before!.filter((g) => g.is_published).sort((a, b) => a.sort_order - b.sort_order || Date.parse(b.created_at) - Date.parse(a.created_at));
  let userId = '';
  let testId = '';
  try {
    console.log('\nEvery published photo, whole');
    for (const [width, columns] of WIDTHS) {
      const page = await newPage(width);
      await page.goto('/gallery', { waitUntil: 'load' });
      const files = await page.locator('[data-gl-photo]').evaluateAll((b) => b.map((x) => x.getAttribute('data-full')));
      const m = await measure(page);
      check(`${width} px: the ${published.length} published photos, in the admin order`, JSON.stringify(files) === JSON.stringify(published.map((g) => g.image)));
      check(`${width} px: none cropped or overlapping, ${columns} columns, no sideways scroll`, !m.cropped.length && !m.overlaps && m.columns === columns && !m.sideways && m.titleFits, m);
      check(`${width} px: gaps ${m.gaps.join('–')} px`, m.gaps[0] >= 11 && m.gaps[1] <= 17);
      await page.context().close();
    }

    const between = await newPage(1440);
    const odd: string[] = [];
    for (const width of [320, 360, 412, 430, 479, 480, 600, 767, 820, 900, 1023, 1199, 1280, 1366, 1439, 1536]) {
      await between.setViewportSize({ width, height: 900 });
      await between.goto('/gallery', { waitUntil: 'load' });
      const m = await measure(between);
      if (m.gaps[0] < 10 || m.gaps[1] > 18.5 || m.cropped.length || m.overlaps || m.sideways) odd.push(`${width}: ${m.gaps.join('–')}`);
    }
    check('Widths in between: whole, no overlap, gaps 10–18.5 px', odd.length === 0, odd);
    await between.context().close();

    console.log('\nMade-up galleries');
    const photo = (image: string, i: number, over: Partial<GalleryItem> = {}): GalleryItem => ({ ...seedContent.gallery[0], image, title: `Photo ${i}`, caption: '', sort_order: i, is_published: true, image_size: null, ...over });
    const svg = (w: number, h: number) => `https://photos.example/${w}x${h}.png`;
    const shapes: [number, number][] = [[1600, 900], [900, 1600], [1000, 1000], [3000, 700], [300, 200], [600, 1500]];
    const withShapes = async (page: Page) =>
      page.route('https://photos.example/**', (r) => {
        const [, w, h] = r.request().url().match(/(\d+)x(\d+)/) ?? [];
        return w ? r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#378"/></svg>` }) : r.abort();
      });
    const csp = { bypassCSP: true };
    for (const [width] of WIDTHS) {
      const page = await newPage(width, csp);
      await withShapes(page);
      await fake(page, Array.from({ length: 30 }, (_, i) => photo(svg(...shapes[i % 6]), i, { image_size: { width: shapes[i % 6][0], height: shapes[i % 6][1] } })));
      const m = await measure(page);
      const shown = () => page.locator('.gl-tile:visible').count();
      const first = await shown();
      await page.getByRole('button', { name: 'Load more photos' }).click();
      const after = await measure(page);
      check(
        `${width} px: landscape, portrait, square and panorama whole; 24 of 30, then all`,
        !m.cropped.length && !m.overlaps && !after.cropped.length && !after.overlaps && first === 24 && (await shown()) === 30 && (await page.locator('.gl-more').count()) === 0,
        { m, after, first },
      );
      await page.context().close();
    }
    {
      const page = await newPage(1440, csp);
      await withShapes(page);
      await fake(page, shapes.map((s, i) => photo(svg(...s), i)));
      await page.waitForTimeout(300);
      const m = await measure(page);
      check('Sizes the server could not read: the tiles still take the photos’ shapes', !m.cropped.length && !m.overlaps, m);
      await page.unroute('**/gallery');
      await fake(page, [photo(svg(300, 200), 1)]);
      await page.locator('.gl-open').click();
      const v = await viewer(page);
      const arrows = await page.locator('.gl-box-prev:visible, .gl-box-next:visible, .gl-box-count:visible').count();
      await page.keyboard.press('ArrowRight');
      check('A single photo: no arrows or counter, and a small photo is not enlarged', arrows === 0 && v.whole && v.notEnlarged, v);
      await page.unroute('**/gallery');
      const seen = errors.length;
      await fake(page, [photo('https://photos.example/broken.png', 1), photo(svg(900, 1600), 2)]);
      await page.locator('.gl-open').first().click();
      await page.getByText('Image could not be loaded').waitFor();
      await page.keyboard.press('ArrowRight');
      await viewer(page);
      check('A broken photo says so, and the next one still opens', !(await page.getByText('Image could not be loaded').isVisible()));
      errors.splice(seen); // the failed request is the point of this check
      await page.context().close();
    }

    console.log('\nPhoto viewer');
    const n = published.length;
    // With a real scrollbar, which Playwright hides by default.
    const bars = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
    const barPage = await bars.newPage({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
    await barPage.goto('/gallery', { waitUntil: 'load' });
    const left = () => barPage.evaluate(() => document.querySelector('.gl-title-cell')!.getBoundingClientRect().left);
    const leftBefore = await left();
    const barWidth = await barPage.evaluate(() => innerWidth - document.documentElement.clientWidth);
    await barPage.locator('[data-gl-photo]').first().click();
    await viewer(barPage);
    check(`No jump when the scrollbar (${barWidth} px) goes away`, barWidth > 0 && (await left()) === leftBefore, [leftBefore, await left()]);
    if (process.env.SHOTS) await barPage.screenshot({ path: `${process.env.SHOTS}/viewer-scrollbar.png` });
    await bars.close();

    const page = await newPage(1440);
    await page.goto('/gallery', { waitUntil: 'load' });
    await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
    const header = () => page.evaluate(() => JSON.stringify([scrollY, document.querySelector('.gl-title-cell')!.getBoundingClientRect(), document.querySelector('#homeNav')?.getBoundingClientRect()]));
    const at = await header();
    const second = page.locator('[data-gl-photo]').nth(1);
    check('Tiles are named buttons', (await second.getAttribute('aria-label')) === `View photo 2 of ${n}${published[1].title ? `: ${published[1].title}` : ''}`);
    await second.click();
    let v = await viewer(page);
    check('A click opens that photo, whole, from the stored file', v.count === `2 / ${n}` && v.src === published[1].image && v.whole && v.notEnlarged && v.caption === [published[1].title, published[1].caption].filter(Boolean).join(' — '), v);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/viewer-1440.png` });
    check('A dialog with a name; focus is inside', await page.evaluate(() => {
      const d = document.querySelector('.gl-box')!;
      return d.getAttribute('role') === 'dialog' && d.getAttribute('aria-modal') === 'true' && Boolean(d.getAttribute('aria-label')) && d.contains(document.activeElement);
    }));
    check('The page behind did not move', (await header()) === at);
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(200);
    check('The page behind does not scroll', (await header()) === at);
    const stops: string[] = [];
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press(i < 4 ? 'Tab' : 'Shift+Tab');
      stops.push(await page.evaluate(() => (document.activeElement?.closest('.gl-box') ? (document.activeElement.getAttribute('aria-label') ?? '') : 'OUTSIDE')));
    }
    check('Tab stays inside and reaches all three buttons', !stops.includes('OUTSIDE') && new Set(stops).size === 3, stops);
    const order = [];
    for (let i = 0; i < n; i++) {
      await page.keyboard.press('ArrowRight');
      order.push((await viewer(page)).src);
    }
    check('Arrow key right: all photos in the grid’s order, last to first', JSON.stringify(order) === JSON.stringify([...published.slice(2), ...published.slice(0, 2)].map((g) => g.image)));
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    v = await viewer(page);
    check('Arrow key left wraps from the first to the last; one photo on screen', v.count === `${n} / ${n}` && v.images === 1, v);
    await page.getByRole('button', { name: 'Next photo' }).click();
    check('The next button', (await viewer(page)).count === `1 / ${n}`);
    await page.getByRole('button', { name: 'Previous photo' }).click();
    check('The previous button', (await viewer(page)).count === `${n} / ${n}`);
    await page.keyboard.press('Escape');
    check('Escape closes; focus is back on the tile', !(await isOpen(page)) && (await second.evaluate((b) => b === document.activeElement)) && (await header()) === at);
    for (const key of ['Enter', 'Space']) {
      await page.waitForTimeout(300);
      await second.focus();
      await page.keyboard.press(key);
      check(`${key} opens`, (await viewer(page)).count === `2 / ${n}`);
      if (key === 'Enter') await page.getByRole('button', { name: 'Close photo viewer' }).click();
      else await page.mouse.click(200, 860);
      check(key === 'Enter' ? 'X closes' : 'A click on the dark area closes', !(await isOpen(page)));
    }
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(300);
    check('The page scrolls again', (await page.evaluate(() => scrollY)) > 300);
    await page.context().close();

    const phone = await newPage(375, { hasTouch: true, isMobile: true, viewport: { width: 375, height: 740 } });
    await phone.goto('/gallery', { waitUntil: 'load' });
    await phone.locator('[data-gl-photo]').first().tap();
    await viewer(phone);
    if (process.env.SHOTS) await phone.screenshot({ path: `${process.env.SHOTS}/viewer-375.png` });
    const cdp = await phone.context().newCDPSession(phone);
    const swipe = async (from: number, to: number) => {
      const p = (x: number) => [{ x, y: 370 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p(from) });
      for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: p(from + ((to - from) * i) / 4) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return (await viewer(phone)).count;
    };
    const swipes = [await swipe(300, 100), await swipe(100, 300), await swipe(100, 300)];
    check('Phone: swipe left = next, right = previous, with wrap-around', swipes.join() === [`2 / ${n}`, `1 / ${n}`, `${n} / ${n}`].join(), swipes);
    const sizes = await phone.locator('.gl-box-btn').evaluateAll((b) => b.map((x) => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height)));
    check('Phone: buttons at least 44 px', sizes.every((s) => s >= 44), sizes);
    await phone.context().close();

    const still = await newPage(1440, { reducedMotion: 'reduce' });
    await still.goto('/gallery', { waitUntil: 'load' });
    await still.locator('[data-gl-photo]').first().click();
    await viewer(still);
    check('Reduced motion: no transition', await still.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.gl-box-img')!).transitionDuration) < 0.001));
    await still.context().close();

    console.log('\nAdmin changes show at once');
    const email = `e2e-gallery-${RUN}@example.com`;
    const password = `E2e-${randomUUID()}`;
    const { data: u, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    userId = u.user.id;
    await svc.from('admin_users').insert({ user_id: userId, email });
    const row = await svc
      .from('gallery_items')
      .insert({ image: '/assets/ooty.jpg', title: `E2E ${RUN}`, sort_order: 9000, is_published: false })
      .select('id')
      .single();
    if (row.error) throw row.error;
    testId = row.data.id;
    const admin = await newPage(1440);
    await admin.goto('/admin/login', { waitUntil: 'networkidle' });
    await admin.fill('#email', email);
    await admin.fill('#password', password);
    await admin.click('button[type=submit]');
    await admin.waitForURL((x) => x.pathname === '/admin');
    /** Position of the test photo on the public page (0 = not shown) and the number of photos. */
    const live = async (title = `E2E ${RUN}`) => {
      const labels = [...(await (await fetch(`${BASE}/gallery`)).text()).matchAll(/data-gl-photo[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
      return `${labels.findIndex((l) => l.endsWith(`: ${title}`)) + 1}/${labels.length}`;
    };
    const tr = admin.locator('tr', { hasText: `E2E ${RUN}` });
    const act = async (click: () => Promise<unknown>) => {
      await Promise.all([admin.waitForResponse((r) => r.request().method() === 'POST' && 'next-action' in r.request().headers()), click()]);
      await admin.waitForTimeout(500);
    };
    admin.on('dialog', (d) => d.accept());
    await admin.goto('/admin/gallery', { waitUntil: 'networkidle' });
    check('Hidden photo: not on the page', (await live()) === `0/${n}`, await live());
    await act(() => tr.getByRole('button', { name: 'Publish', exact: true }).click());
    check('Published: shown last', (await live()) === `${n + 1}/${n + 1}`, await live());
    await admin.goto(`/admin/gallery/${testId}`, { waitUntil: 'networkidle' });
    await admin.locator('[name=sort_order]').fill('-5');
    await admin.locator('[name=title]').fill(`E2E ${RUN} edited`);
    await act(() => admin.getByRole('button', { name: /save/i }).first().click());
    check('New order and title: shown first, with the new title', (await live(`E2E ${RUN} edited`)) === `1/${n + 1}`, await live(`E2E ${RUN} edited`));
    await admin.goto('/admin/gallery', { waitUntil: 'networkidle' });
    await act(() => tr.getByRole('button', { name: 'Unpublish', exact: true }).click());
    check('Hidden again: gone', (await live()) === `0/${n}`, await live());
    // The list does not refresh itself after Publish/Unpublish (the button stays on …): load it again.
    await admin.goto('/admin/gallery', { waitUntil: 'networkidle' });
    await act(() => tr.getByRole('button', { name: 'Publish', exact: true }).click());
    await admin.goto('/admin/gallery', { waitUntil: 'networkidle' });
    const shownBefore = await live(`E2E ${RUN} edited`);
    await act(() => tr.getByRole('button', { name: 'Delete', exact: true }).click());
    check('Deleted: gone', shownBefore === `1/${n + 1}` && (await live(`E2E ${RUN} edited`)) === `0/${n}`, [shownBefore, await live(`E2E ${RUN} edited`)]);
    await admin.context().close();

    check('No console errors', errors.length === 0, errors);
  } finally {
    await browser.close();
    console.log('\nCleanup');
    if (testId) await svc.from('gallery_items').delete().eq('id', testId);
    if (userId) await svc.auth.admin.deleteUser(userId);
    await svc.from('login_attempts').delete().like('key', `%e2e-gallery-${RUN}%`);
    const { data: after } = await svc.from('gallery_items').select('*').order('id');
    check('The gallery is exactly as before', JSON.stringify(after) === JSON.stringify(before));
  }
  console.log(failures ? `\n${failures} FAILED` : '\nAll passed');
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
