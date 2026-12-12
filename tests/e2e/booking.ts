/**
 * End-to-end test of the Booking page (/booking) against a running app and the real Supabase project.
 *
 *   BASE_URL=http://localhost:3100 npm run test:e2e:booking
 *
 * Checks: every button under the Services cards (no 404; /booking links pre-select their service),
 * ?service= keys, fields per service, client and server validation (past date, phone, honeypot,
 * other origin, rate limit), a valid booking (saved as a "Booking form" enquiry, shown in
 * /admin/enquiries, WhatsApp opened with the right number and message), the save failing (WhatsApp
 * still opens, a note is shown), accessibility basics (labels, 16 px inputs, 44 px targets on
 * phones) and console errors.
 *
 * Safe on the real project: changes no site content. Test bookings are named "E2E Booking <run>"
 * and deleted at the end, as is the throw-away admin user (also on failure).
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type Page } from 'playwright';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
if (!SB_URL || !SECRET) throw new Error('Missing Supabase variables in .env.local');
const svc = createClient(SB_URL, SECRET, { auth: { persistSession: false } });
const RUN = randomUUID().slice(0, 8);
const START = new Date().toISOString();
const NAME = `E2E Booking ${RUN}`;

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

/** A fresh 10-digit mobile number per use (the phone rate limit is 3 per 15 minutes). */
const phone = () => `9${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
const india = (offsetDays: number) => {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
};

/** window.open is recorded (and not followed), so the WhatsApp URL can be checked. */
const RECORD_OPEN = `window.__opened = []; window.open = function (u) { window.__opened.push(String(u)); return null; };`;
const opened = (page: Page) => page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);

async function fillValid(page: Page, p: string, extra: { name?: string } = {}) {
  await page.selectOption('#bk-service', 'Airport Transfer');
  await page.fill('#bk-name', extra.name ?? NAME);
  await page.fill('#bk-phone', p);
  await page.fill('#bk-pickup', 'Trichy Airport');
  await page.fill('#bk-drop', 'Srirangam Temple');
  await page.fill('#bk-date', india(3));
  await page.fill('#bk-time', '06:30');
  await page.fill('#bk-passengers', '3');
  const vehicle = await page.$$eval('#bk-vehicle option', (os) => (os as HTMLOptionElement[]).map((o) => o.value).find((v) => v) ?? '');
  await page.selectOption('#bk-vehicle', vehicle);
  await page.fill('#bk-message', 'Two suitcases, please call on arrival.');
  return vehicle;
}

async function main() {
  console.log(`Booking page end-to-end test · ${BASE} · run ${RUN}`);
  const { data: info } = await svc.from('contact_info').select('whatsapp_number').limit(1).single();
  const WA = String(info?.whatsapp_number ?? '').replace(/\D/g, '');
  const browser = await chromium.launch();
  let adminId: string | null = null;

  try {
    // -----------------------------------------------------------------------------------------
    await step('Services page: every button under the service cards', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/services`);
      const buttons = await page.$$eval('.service-editorial-card', (cards) =>
        cards.map((card) => ({
          card: card.querySelector('h3')?.textContent?.trim() ?? '',
          actions: Array.from(card.querySelectorAll('.card-action-row > a, .card-action-row > button')).map((b) => ({
            label: b.textContent?.trim() ?? '',
            href: b.getAttribute('href'),
            service: b.getAttribute('data-enquire-service'),
          })),
        })),
      );
      check(`six service cards (${buttons.length})`, buttons.length === 6);
      const expected: Record<string, string> = { airport: 'Airport Transfer', oneway: 'One Way Taxi', outstation: 'Round Trip / Outstation' };
      for (const c of buttons) {
        for (const [i, a] of c.actions.entries()) {
          const label = `${c.card} → "${a.label}"`;
          await page.goto(`${BASE}/services`);
          const target = page.locator('.service-editorial-card').filter({ hasText: c.card }).locator('.card-action-row > a, .card-action-row > button').nth(i);
          if (a.href) {
            const [res] = await Promise.all([page.waitForNavigation(), target.click()]);
            const status = res?.status() ?? 0;
            const url = new URL(page.url());
            if (url.pathname === '/booking') {
              const key = url.searchParams.get('service') ?? '';
              const selected = await page.inputValue('#bk-service');
              check(`${label}: ${url.pathname}${url.search} → ${status}, service "${selected}"`, status === 200 && selected === (expected[key] ?? ''));
            } else {
              check(`${label}: ${url.pathname}${url.search} → ${status}`, status === 200);
            }
          } else {
            await target.click();
            await page.locator('#enquiryModalBackdrop.active').waitFor({ timeout: 3000 });
            const selected = await page.inputValue('#eq-service');
            check(`${label}: opens the enquiry popup with "${selected}"`, Boolean(selected));
          }
        }
      }
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Service keys and fields per service', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      page.on('pageerror', (e) => errors.push(e.message));
      for (const [q, want] of [
        ['?service=airport', 'Airport Transfer'],
        ['?service=oneway', 'One Way Taxi'],
        ['?service=outstation', 'Round Trip / Outstation'],
        ['?service=hotel', 'Hotel Assistance'],
        ['?service=Outstation%20Trips', 'Round Trip / Outstation'],
        ['?service=helicopter', ''],
        ['', ''],
      ] as const) {
        const res = await page.goto(`${BASE}/booking${q}`);
        check(`/booking${q} → ${res?.status()}, service "${await page.inputValue('#bk-service')}"`, res?.status() === 200 && (await page.inputValue('#bk-service')) === want);
      }
      await page.goto(`${BASE}/booking?service=hotel`);
      check('Hotel assistance: no drop location', await page.locator('#bk-drop').isHidden());
      await page.selectOption('#bk-service', 'Local Sightseeing');
      check('Local sightseeing: no drop location', await page.locator('#bk-drop').isHidden());
      await page.selectOption('#bk-service', 'One Way Taxi');
      check('One way: drop location shown and required', (await page.locator('#bk-drop').isVisible()) && (await page.locator('#bk-drop').evaluate((e) => (e as HTMLInputElement).required)));
      check('no console errors on /booking', errors.length === 0, errors.join(' | '));
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Validation in the browser', async () => {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
      await ctx.addInitScript(RECORD_OPEN);
      const page = await ctx.newPage();
      let posted = 0;
      page.on('request', (r) => r.url().endsWith('/api/enquiry') && posted++);
      await page.goto(`${BASE}/booking`);
      await page.click('#bookingSubmit');
      const errs = async (ids: string[]) => Promise.all(ids.map(async (id) => (await page.textContent(`#${id}-error`))?.trim() ?? ''));
      const msgs = await errs(['bk-service', 'bk-name', 'bk-phone', 'bk-pickup', 'bk-drop', 'bk-date']);
      check('empty form: an inline error under each required field', msgs.every(Boolean), JSON.stringify(msgs));
      check('empty form: focus moves to the first error (service)', (await page.evaluate(() => document.activeElement?.id)) === 'bk-service');
      check('empty form: nothing sent, WhatsApp not opened', posted === 0 && (await opened(page)).length === 0);
      await fillValid(page, '12345');
      await page.fill('#bk-date', india(-1));
      await page.click('#bookingSubmit');
      const [ph, dt] = await errs(['bk-phone', 'bk-date']);
      check(`invalid phone rejected ("${ph}")`, /10-digit/.test(ph));
      check(`past date rejected ("${dt}")`, /past/.test(dt));
      check('invalid data: nothing sent, WhatsApp not opened', posted === 0 && (await opened(page)).length === 0);
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    let validPhone = '';
    await step('A valid booking: saved, WhatsApp opened with the right number and message', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(RECORD_OPEN);
      const page = await ctx.newPage();
      await page.goto(`${BASE}/booking?service=airport`);
      validPhone = phone();
      const vehicle = await fillValid(page, validPhone);
      const [res] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/enquiry')), page.click('#bookingSubmit')]);
      check(`API answered ${res.status()}`, res.status() === 200);
      await page.locator('#bookingDone').waitFor({ state: 'visible' });
      check('success message shown', await page.locator('#bookingDoneTitle').isVisible());
      check('no failure note', await page.locator('#bookingDoneNote').isHidden());
      const urls = await opened(page);
      const url = urls[0] ?? '';
      check(`WhatsApp opened once, number from Contact settings (wa.me/${WA})`, urls.length === 1 && url.startsWith(`https://wa.me/${WA}?text=`), url.slice(0, 40));
      const text = decodeURIComponent(url.split('?text=')[1] ?? '');
      const p10 = validPhone;
      for (const part of ['Service: Airport Transfer', `Name: ${NAME}`, `Phone: +91 ${p10.slice(0, 5)} ${p10.slice(5)}`, 'Pickup: Trichy Airport', 'Drop: Srirangam Temple', 'Date: ', 'Time: 6:30 AM', 'Passengers: 3', `Vehicle: ${vehicle}`, 'Message: Two suitcases']) {
        check(`message has "${part}"`, text.includes(part), text);
      }
      check('"Open WhatsApp again" opens the same message', (await page.getAttribute('#bookingWhatsAppAgain', 'href')) === url);
      const { data: rows } = await svc.from('enquiries').select('*').eq('phone', `+91 ${p10.slice(0, 5)} ${p10.slice(5)}`).gte('created_at', START);
      const row = rows?.[0];
      check('saved in enquiries with source "booking"', rows?.length === 1 && row.source === 'booking' && row.service === 'Airport Transfer', JSON.stringify(rows));
      check('saved with its trip details', row?.details?.pickup === 'Trichy Airport' && row?.details?.drop === 'Srirangam Temple' && row?.details?.page === '/booking' && row?.passengers === 3 && row?.travel_date === india(3));
      await page.click('#bookingAnother');
      check('"Book another ride" shows an empty form again', (await page.locator('#bookingForm').isVisible()) && (await page.inputValue('#bk-name')) === '');
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('The booking shows in /admin/enquiries (throw-away admin)', async () => {
      const email = `e2e-booking-${RUN}@example.com`;
      const password = `E2e!${randomUUID()}`;
      const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw new Error(`createUser: ${error?.message}`);
      adminId = data.user.id;
      const { error: e2 } = await svc.from('admin_users').insert({ user_id: adminId, email });
      if (e2) throw new Error(`admin_users: ${e2.message}`);
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/admin/login`);
      await page.fill('#email', email);
      await page.fill('#password', password);
      await Promise.all([page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 20000 }), page.click('button[type=submit]')]);
      await page.goto(`${BASE}/admin/enquiries`);
      const row = page.locator('tr').filter({ hasText: NAME }).first();
      check('listed in Enquiries', await row.isVisible());
      check('marked "Booking"', await row.locator('.adm-badge', { hasText: 'Booking' }).isVisible());
      await row.getByRole('link', { name: NAME }).click();
      await page.waitForURL(/\/admin\/enquiries\/[0-9a-f-]{36}/);
      const shown = await page.getByText('Booking form', { exact: true }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
      check('detail page: "From: Booking form"', shown);
      await page.goto(`${BASE}/admin/contact`);
      check('Contact settings: Booking page hero card', await page.getByRole('link', { name: 'View the Booking page' }).isVisible());
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Save fails (database offline / network down): WhatsApp still opens, a note is shown', async () => {
      for (const mode of ['500', 'abort'] as const) {
        const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
        await ctx.addInitScript(RECORD_OPEN);
        const page = await ctx.newPage();
        await page.route('**/api/enquiry', (r) =>
          mode === 'abort' ? r.abort('internetdisconnected') : r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, message: 'Could not save' }) }),
        );
        await page.goto(`${BASE}/booking?service=oneway`);
        await fillValid(page, phone());
        await page.selectOption('#bk-service', 'One Way Taxi');
        await page.click('#bookingSubmit');
        await page.locator('#bookingDone').waitFor({ state: 'visible' });
        const urls = await opened(page);
        check(`${mode}: WhatsApp opened`, urls.length === 1 && urls[0].startsWith(`https://wa.me/${WA}?text=`));
        check(`${mode}: friendly note shown`, /could not save your booking/i.test((await page.textContent('#bookingDoneNote')) ?? '') && (await page.locator('#bookingDoneNote').isVisible()));
        await ctx.close();
      }
    });

    // -----------------------------------------------------------------------------------------
    await step('Honeypot filled: answered as saved, nothing stored', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(RECORD_OPEN);
      const page = await ctx.newPage();
      await page.goto(`${BASE}/booking`);
      const p = phone();
      await fillValid(page, p);
      await page.evaluate(() => ((document.getElementById('bk-website') as HTMLInputElement).value = 'http://spam.example'));
      const [res] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/enquiry')), page.click('#bookingSubmit')]);
      check(`API answered ${res.status()} {ok:true}`, res.status() === 200 && (await res.json()).ok === true);
      const { count } = await svc.from('enquiries').select('id', { count: 'exact', head: true }).eq('phone', `+91 ${p.slice(0, 5)} ${p.slice(5)}`);
      check('no row stored', count === 0);
      await ctx.close();
    });

    // -----------------------------------------------------------------------------------------
    await step('Server-side checks on POST /api/enquiry (form: booking)', async () => {
      const post = (body: object, origin = BASE) =>
        fetch(`${BASE}/api/enquiry`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify({ form: 'booking', ...body }) });
      const good = { name: NAME, service: 'One Way Taxi', pickup: 'Trichy', drop: 'Madurai', travel_date: india(2) };
      const r1 = await post({ ...good, phone: phone(), travel_date: india(-1) });
      check(`past date → ${r1.status} travel_date error`, r1.status === 400 && Boolean((await r1.json()).errors?.travel_date));
      const r2 = await post({ ...good, phone: phone(), drop: '' });
      check(`one way without drop → ${r2.status} drop error`, r2.status === 400 && Boolean((await r2.json()).errors?.drop));
      const r3 = await post({ ...good, phone: '+44 7700 900123' });
      check(`foreign phone → ${r3.status}`, r3.status === 400);
      const r4 = await post({ ...good, phone: phone() }, 'https://evil.example');
      check(`other origin → ${r4.status}`, r4.status === 403);
      const same = phone();
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) statuses.push((await post({ ...good, phone: same })).status);
      check(`rate limit: 3 saved, the 4th refused (${statuses.join(', ')})`, statuses.join(',') === '200,200,200,429');
    });

    // -----------------------------------------------------------------------------------------
    await step('Accessibility basics on a phone (375 px)', async () => {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
      const page = await ctx.newPage();
      await page.goto(`${BASE}/booking?service=airport`);
      const info = await page.$$eval('#bookingForm input:not([type=hidden]):not(#bk-website), #bookingForm select, #bookingForm textarea, #bookingSubmit', (els) =>
        els
          .filter((e) => (e as HTMLElement).offsetParent !== null)
          .map((e) => ({
            id: e.id,
            label: e.id ? Boolean(document.querySelector(`label[for="${e.id}"]`)) || e.tagName === 'BUTTON' : false,
            font: parseFloat(getComputedStyle(e).fontSize),
            h: e.getBoundingClientRect().height,
            tag: e.tagName,
          })),
      );
      check('every field has a label', info.every((i) => i.label), JSON.stringify(info.filter((i) => !i.label)));
      check('inputs at least 16 px text', info.filter((i) => i.tag !== 'BUTTON').every((i) => i.font >= 16), JSON.stringify(info.map((i) => [i.id, i.font])));
      check('tap targets at least 44 px tall', info.every((i) => i.h >= 44), JSON.stringify(info.map((i) => [i.id, Math.round(i.h)])));
      // Keyboard: Tab from the service list reaches the submit button through the visible fields.
      await page.focus('#bk-service');
      const order: string[] = [];
      for (let i = 0; i < 30; i++) {
        await page.keyboard.press('Tab');
        order.push(await page.evaluate(() => document.activeElement?.id ?? ''));
        if (order.at(-1) === 'bookingSubmit') break;
      }
      const stops = order.filter((id, i) => id !== order[i - 1]); // date/time inputs have a stop per part
      check(`keyboard order: ${stops.join(' → ')}`, order.at(-1) === 'bookingSubmit' && !order.includes('bk-website'));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check('no horizontal scrolling', !overflow);
      await ctx.close();
    });
  } finally {
    console.log('\nCleanup');
    const del = await svc.from('enquiries').delete({ count: 'exact' }).like('name', `${NAME}%`).gte('created_at', START);
    console.log(`  removed ${del.count ?? 0} test booking(s)${del.error ? ` (error: ${del.error.message})` : ''}`);
    if (adminId) {
      await svc.from('admin_users').delete().eq('user_id', adminId);
      await svc.auth.admin.deleteUser(adminId);
      await svc.from('login_attempts').delete().gte('created_at', START).like('key', `%e2e-booking-${RUN}%`);
      console.log('  removed the throw-away admin');
    }
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
