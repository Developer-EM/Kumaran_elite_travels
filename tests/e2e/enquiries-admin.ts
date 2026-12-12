/**
 * End-to-end test of /admin/enquiries (layout, pagination, row / bulk / detail deletes, the delete
 * API) against the app running on the in-memory mock Supabase — never the real project.
 *
 *   1. npx tsx tests/mock-supabase/server.ts
 *   2. NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock-publishable \
 *      SUPABASE_SECRET_KEY=mock-secret CONTENT_SOURCE=seed ADMIN_EMAILS= npx next dev -p 3101
 *   3. BASE_URL=http://localhost:3101 npm run test:e2e:enquiries
 *
 * Screenshots of the cards, the dialog and the detail page go to tests/visual/enquiries/.
 */
import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { chromium, type Page, type BrowserContext } from 'playwright';
import { adminLogin } from '../visual/enquiries-shots';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3101').replace(/\/$/, '');
const MOCK = (process.env.MOCK_URL ?? 'http://127.0.0.1:54329').replace(/\/$/, '');
const OUT = 'tests/visual/enquiries';
const WIDTHS = [375, 768, 1024, 1440, 1920];

const results: { name: string; ok: boolean }[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
}
async function step(name: string, fn: () => Promise<void>) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (err) {
    check(`${name}: completed without error`, false, err instanceof Error ? err.message.split('\n')[0] : String(err));
  }
}

type Row = { id: string; name: string; source: string; service: string; phone: string };
const mockRows = async (): Promise<Row[]> => (await fetch(`${MOCK}/__mock/tables/enquiries`)).json();
const reset = (enquiries: number) => fetch(`${MOCK}/__mock/reset`, { method: 'POST', body: JSON.stringify({ enquiries }) });
const inDb = async (id: string) => (await mockRows()).some((r) => r.id === id);

const rowsOnPage = (page: Page) => page.locator('.adm-enq-table tbody tr');
const firstRow = async (page: Page) => {
  const tr = rowsOnPage(page).first();
  const name = (await tr.locator('td.adm-enq-name a').textContent())!.trim();
  const href = (await tr.locator('td.adm-enq-name a').getAttribute('href'))!;
  return { tr, name, id: href.split('/').pop()! };
};
const toastText = (page: Page) => page.locator('.adm-toast span').first().textContent({ timeout: 10_000 });
const summary = (page: Page) => page.locator('.adm-head .adm-muted').first().textContent();

async function open(page: Page, path = '/admin/enquiries') {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;');
  const page = await ctx.newPage();
  const consoleErrors: string[] = [];
  // The 500 answered on purpose in "Delete failing" is expected.
  page.on('console', (m) => m.type() === 'error' && !/status of 500/.test(m.text()) && consoleErrors.push(`${page.url()}: ${m.text().slice(0, 200)}`));
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()}: ${e.message}`));

  await reset(45);

  await step('API refuses callers who are not signed-in admins', async () => {
    const id = (await mockRows())[0].id;
    const one = await fetch(`${BASE}/api/admin/enquiries/${id}`, { method: 'DELETE', headers: { Origin: BASE } });
    check('DELETE one without a session → 401', one.status === 401, one.status);
    const bulk = await fetch(`${BASE}/api/admin/enquiries`, { method: 'DELETE', headers: { Origin: BASE, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [id] }) });
    check('bulk DELETE without a session → 401', bulk.status === 401, bulk.status);
    check('nothing was deleted', await inDb(id));
  });

  await adminLogin(page);

  await step('API validation (signed in)', async () => {
    const req = page.request;
    const headers = { Origin: BASE, 'Content-Type': 'application/json' };
    const bad = await req.delete(`${BASE}/api/admin/enquiries/not-a-uuid`, { headers });
    check('invalid id → 400', bad.status() === 400, bad.status());
    const missing = await req.delete(`${BASE}/api/admin/enquiries/${randomUUID()}`, { headers });
    check('unknown id → 404', missing.status() === 404, missing.status());
    const many = await req.delete(`${BASE}/api/admin/enquiries`, { headers, data: { ids: Array.from({ length: 101 }, () => randomUUID()) } });
    check('101 ids → 400 "At most 100"', many.status() === 400 && /100/.test((await many.json()).message), many.status());
    const none = await req.delete(`${BASE}/api/admin/enquiries`, { headers, data: { ids: [] } });
    check('no ids → 400', none.status() === 400, none.status());
    const mixed = await req.delete(`${BASE}/api/admin/enquiries`, { headers, data: { ids: [(await mockRows())[0].id, 'x'] } });
    check('one invalid id in the list → 400 and nothing deleted', mixed.status() === 400 && (await mockRows()).length === 45, mixed.status());
    const csrf = await req.delete(`${BASE}/api/admin/enquiries/${(await mockRows())[0].id}`, { headers: { Origin: 'https://evil.example' } });
    check('another site (CSRF) → 403', csrf.status() === 403, csrf.status());
    check('still 45 enquiries', (await mockRows()).length === 45);
  });

  await step('Layout at 375 / 768 / 1024 / 1440 / 1920 px (45 enquiries)', async () => {
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 900 });
      await open(page);
      const m = await page.evaluate(() => {
        const lines = (el: Element) => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return new Set([...r.getClientRects()].filter((x) => x.width > 0).map((x) => Math.round(x.top))).size;
        };
        const shown = (el: Element) => (el as HTMLElement).offsetParent !== null;
        const heads = [...document.querySelectorAll('.adm-enq-table thead th')].filter(shown).map((th) => {
          const s = getComputedStyle(th);
          return `${s.fontSize}/${s.fontWeight}/${s.letterSpacing}/${s.color}/${s.textTransform}`;
        });
        return {
          pageScroll: document.documentElement.scrollWidth > window.innerWidth,
          phonesWrapped: [...document.querySelectorAll('.adm-enq-table a[href^="tel:"]')].filter((a) => lines(a) > 1).length,
          datesWrapped: [...document.querySelectorAll('.adm-enq-received .adm-enq-nowrap, .adm-enq-received .adm-enq-time')].filter((a) => lines(a) > 1).length,
          headStyles: new Set(heads).size,
          headsShown: heads.length,
          cards: getComputedStyle(document.querySelector('.adm-enq-table tbody tr')!).display === 'grid',
          rows: document.querySelectorAll('.adm-enq-table tbody tr').length,
          pages: document.querySelector('.adm-enq-pages')?.textContent ?? '',
        };
      });
      check(`${w}px: no page-level horizontal scroll`, !m.pageScroll);
      check(`${w}px: no phone number or received date/time broken over lines`, m.phonesWrapped === 0 && m.datesWrapped === 0, m);
      if (w >= 900) check(`${w}px: table with one header style (${m.headsShown} labels)`, !m.cards && m.headStyles === 1 && m.headsShown === 10, m);
      else check(`${w}px: one card per enquiry`, m.cards);
      check(`${w}px: 20 per page, "Page 1 of 3 · 45 enquiries"`, m.rows === 20 && /Page 1 of 3 · 45 enquiries/.test(m.pages), m);
      await page.screenshot({ path: `${OUT}/after-viewport-${w}.png`, caret: 'initial' });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step('Pagination', async () => {
    await open(page);
    await page.getByRole('link', { name: 'Next →' }).click();
    await page.waitForURL(/page=2/);
    check('Next → page 2', /Page 2 of 3/.test((await page.locator('.adm-enq-pages').textContent()) ?? ''));
    await page.getByRole('link', { name: '← Previous' }).click();
    await page.waitForURL((u) => u.searchParams.get('page') === '1');
    check('Previous → page 1', /Page 1 of 3/.test((await page.locator('.adm-enq-pages').textContent()) ?? ''));
    const all = await mockRows();
    const newest = [...all].sort((a, b) => ((a as unknown as { created_at: string }).created_at < (b as unknown as { created_at: string }).created_at ? 1 : -1))[0];
    check('newest first', (await firstRow(page)).id === newest.id);
  });

  await step('Delete one: cancel, Escape, focus trap, then confirm', async () => {
    await open(page);
    const { tr, name, id } = await firstRow(page);
    await tr.getByRole('button', { name: /^Delete the enquiry/ }).click();
    const dialog = page.locator('dialog.adm-dialog[open]');
    check('dialog text', ((await dialog.locator('p').textContent()) ?? '') === `Delete this enquiry from ${name}? This cannot be undone.`);
    check('focus starts on Cancel', (await page.evaluate(() => document.activeElement?.textContent)) === 'Cancel');
    for (let i = 0; i < 5; i++) await page.keyboard.press('Tab');
    check('Tab stays in the dialog', await page.evaluate(() => !!document.activeElement?.closest('dialog')));
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    check('Cancel closes, nothing deleted', (await page.locator('dialog.adm-dialog[open]').count()) === 0 && (await inDb(id)));
    check('focus back on the row Delete button', await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? '').startsWith('Delete the enquiry')));
    await tr.getByRole('button', { name: /^Delete the enquiry/ }).click();
    await page.keyboard.press('Escape');
    check('Escape closes, nothing deleted', (await page.locator('dialog.adm-dialog[open]').count()) === 0 && (await inDb(id)));

    // Slow the request down to see the busy state.
    await page.route('**/api/admin/enquiries/**', async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.continue();
    });
    await tr.getByRole('button', { name: /^Delete the enquiry/ }).click();
    await page.screenshot({ path: `${OUT}/after-dialog-1440.png`, caret: 'initial' });
    await dialog.getByRole('button', { name: 'Delete' }).click();
    const busy = page.locator('dialog.adm-dialog[open] .adm-btn--danger');
    check('Delete button disabled while running', await busy.isDisabled());
    await page.keyboard.press('Escape');
    check('Escape ignored while running', (await page.locator('dialog.adm-dialog[open]').count()) === 1);
    check('toast "Enquiry deleted"', (await toastText(page)) === 'Enquiry deleted');
    await page.unroute('**/api/admin/enquiries/**');
    await page.waitForFunction((n) => ![...document.querySelectorAll('td.adm-enq-name a')].some((a) => a.getAttribute('href')?.endsWith(n)), id);
    check('row removed without a reload', true);
    check('count updated to 44', /\(44 in all\)/.test((await summary(page)) ?? ''));
    await page.waitForFunction(() => document.querySelectorAll('.adm-enq-table tbody tr').length === 20, null, { timeout: 10_000 });
    check('page refilled to 20 rows from the next page', true);
    check('gone from the database', !(await inDb(id)));
    await page.reload({ waitUntil: 'networkidle' });
    check('still gone after a reload', (await page.locator(`a[href="/admin/enquiries/${id}"]`).count()) === 0);
  });

  await step('Delete failing shows an error and keeps the row', async () => {
    await open(page);
    const { tr, id } = await firstRow(page);
    await page.route('**/api/admin/enquiries/**', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, message: 'The enquiry could not be deleted. Please try again.' }) }));
    await tr.getByRole('button', { name: /^Delete the enquiry/ }).click();
    await page.locator('dialog.adm-dialog[open]').getByRole('button', { name: 'Delete' }).click();
    check('error toast', (await toastText(page)) === 'The enquiry could not be deleted. Please try again.');
    check('row still listed and in the database', (await page.locator(`a[href="/admin/enquiries/${id}"]`).count()) > 0 && (await inDb(id)));
    await page.unroute('**/api/admin/enquiries/**');
  });

  await step('Bulk delete with checkboxes', async () => {
    await open(page);
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const tr = rowsOnPage(page).nth(i);
      ids.push((await tr.locator('td.adm-enq-name a').getAttribute('href'))!.split('/').pop()!);
      await tr.locator('td.adm-enq-chk input').check();
    }
    const bar = page.locator('.adm-enq-bulk');
    check('bar shows "3 selected"', /3 selected/.test((await bar.textContent()) ?? ''));
    await bar.getByRole('button', { name: 'Delete selected' }).click();
    check('dialog "Delete 3 enquiries? This cannot be undone."', (await page.locator('dialog.adm-dialog[open] p').textContent()) === 'Delete 3 enquiries? This cannot be undone.');
    await page.locator('dialog.adm-dialog[open]').getByRole('button', { name: 'Delete 3' }).click();
    check('toast "3 enquiries deleted"', (await toastText(page)) === '3 enquiries deleted');
    await page.waitForFunction(() => /\(41 in all\)/.test(document.querySelector('.adm-head .adm-muted')?.textContent ?? ''));
    check('count 41, bar gone', (await bar.count()) === 0);
    await page.waitForFunction(() => document.querySelectorAll('.adm-enq-table tbody tr').length === 20, null, { timeout: 10_000 });
    const left = await mockRows();
    check('all 3 gone from the database', ids.every((id) => !left.some((r) => r.id === id)) && left.length === 41);

    await page.locator('thead input[type=checkbox]').check();
    check('select all on this page → "20 selected"', /20 selected/.test((await bar.textContent()) ?? ''));
    await bar.getByRole('button', { name: 'Clear selection' }).click();
    check('Clear selection', (await bar.count()) === 0 && (await page.locator('tbody input[type=checkbox]:checked').count()) === 0);
  });

  await step('Detail page: all fields, Call, WhatsApp, Delete', async () => {
    await open(page);
    const { name, id } = await firstRow(page);
    await page.locator(`a[aria-label="View the enquiry from ${name}"]`).click();
    await page.waitForURL(new RegExp(`/admin/enquiries/${id}$`));
    const row = (await mockRows()).find((r) => r.id === id)!;
    const digits = row.phone.replace(/\D/g, '');
    const wa = (await page.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')) ?? '';
    check('WhatsApp: wa.me/<91…> with a greeting', wa.startsWith(`https://wa.me/${digits}?text=`) && decodeURIComponent(wa).includes(`Hello ${name}`), wa);
    check('Call: tel:+91…', (await page.getByRole('link', { name: 'Call' }).getAttribute('href')) === `tel:+${digits}`);
    const text = (await page.locator('.adm-enq-detail').textContent()) ?? '';
    check('shows Received, From, Phone, Service', ['Received', 'From', 'Phone', 'Service'].every((l) => text.includes(l)));
    check('source badge', (await page.locator('.adm-head .adm-badge').count()) === 1);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    check('dialog names the customer', (await page.locator('dialog.adm-dialog[open] p').textContent()) === `Delete this enquiry from ${name}? This cannot be undone.`);
    await page.locator('dialog.adm-dialog[open]').getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL((u) => u.pathname === '/admin/enquiries');
    check('back on the list with "Enquiry deleted"', (await toastText(page)) === 'Enquiry deleted');
    check('gone from the database', !(await inDb(id)));
    await page.waitForURL((u) => !u.search.includes('deleted'));
    check('?deleted=1 removed from the address', true);
  });

  await step('Delete the last item on a page → previous page', async () => {
    await reset(21);
    await open(page, '/admin/enquiries?page=2');
    check('page 2 has 1 enquiry', (await rowsOnPage(page).count()) === 1);
    const { tr, id } = await firstRow(page);
    await tr.getByRole('button', { name: /^Delete the enquiry/ }).click();
    await page.locator('dialog.adm-dialog[open]').getByRole('button', { name: 'Delete' }).click();
    await page.waitForURL((u) => u.searchParams.get('page') === '1');
    await page.waitForFunction(() => document.querySelectorAll('.adm-enq-table tbody tr').length === 20);
    check('moved to page 1 with 20 rows, no page links', (await page.locator('.adm-enq-pages').count()) === 0);
    check('gone from the database', !(await inDb(id)));
  });

  await step('Delete everything → empty state', async () => {
    await open(page);
    await page.locator('thead input[type=checkbox]').check();
    await page.locator('.adm-enq-bulk').getByRole('button', { name: 'Delete selected' }).click();
    await page.locator('dialog.adm-dialog[open]').getByRole('button', { name: 'Delete 20' }).click();
    await page.getByText('No enquiries yet.').waitFor({ timeout: 10_000 });
    check('"No enquiries yet." shown', true);
    check('database empty', (await mockRows()).length === 0);
    await page.reload({ waitUntil: 'networkidle' });
    check('still empty after a reload', await page.getByText('No enquiries yet.').isVisible());
  });

  await step('New enquiries from the Booking page and the "Plan Your Journey" form', async () => {
    const day = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const post = (body: object) => page.request.post(`${BASE}/api/enquiry`, { headers: { Origin: BASE, 'Content-Type': 'application/json' }, data: body });
    const popup = await post({ name: 'Popup Tester', phone: '9876500011', service: 'Airport Transfer', pickup: 'Trichy Airport', drop: 'Srirangam', travel_date: day, contact_method: 'WhatsApp', message: 'Line one\nLine two of a long message.' });
    const booking = await post({ form: 'booking', name: 'Booking Tester', phone: '9876500022', service: 'One Way Taxi', pickup: 'Trichy', drop: 'Madurai', travel_date: day, contact_method: 'Call', passengers: 3 });
    check('both saved (200)', popup.status() === 200 && booking.status() === 200, [popup.status(), await popup.text(), booking.status(), await booking.text()]);
    await open(page);
    const popupRow = page.locator('tr', { hasText: 'Popup Tester' });
    const bookingRow = page.locator('tr', { hasText: 'Booking Tester' });
    check('popup listed with "Plan Your Journey"', await popupRow.locator('.adm-badge', { hasText: 'Plan Your Journey' }).isVisible());
    check('booking listed with "Booking"', await bookingRow.locator('.adm-badge', { hasText: 'Booking' }).isVisible());
    check('route and contact shown', /Trichy Airport → Srirangam/.test((await popupRow.textContent()) ?? '') && /Call/.test((await bookingRow.textContent()) ?? ''));
    await bookingRow.getByRole('link', { name: 'Booking Tester', exact: true }).click();
    await page.waitForURL(/\/admin\/enquiries\/[0-9a-f-]{36}/);
    check('detail: "Booking form"', await page.getByText('Booking form', { exact: true }).isVisible());
    await open(page);
    await popupRow.getByRole('link', { name: 'Popup Tester', exact: true }).click();
    await page.waitForURL(/\/admin\/enquiries\/[0-9a-f-]{36}/);
    check('detail: full message', ((await page.locator('.adm-enq-detail').textContent()) ?? '').includes('Line two of a long message.'));
    await page.setViewportSize({ width: 375, height: 800 });
    await page.reload({ waitUntil: 'networkidle' });
    check('detail at 375px: no horizontal scroll', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.screenshot({ path: `${OUT}/after-detail-375.png`, fullPage: true, caret: 'initial' });
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.screenshot({ path: `${OUT}/after-dialog-375.png`, caret: 'initial' });
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step('Other admin pages still load', async () => {
    for (const p of ['/admin', '/admin/contact', '/admin/home', '/admin/vehicles']) {
      const res = await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' });
      check(`${p} → ${res?.status()}`, res?.status() === 200 && !(await page.locator('.adm-enq').count()));
    }
  });

  check('no console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3));
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
