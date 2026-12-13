/**
 * End-to-end test of the simplified admin add/edit forms against the app on the in-memory mock
 * Supabase (never the real project), with the public pages reading the mock's tables:
 *
 *   1. MOCK_PORT=54330 MOCK_CONTENT=seed npx tsx tests/mock-supabase/server.ts
 *   2. NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54330 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock-publishable \
 *      SUPABASE_SECRET_KEY=mock-secret CONTENT_SOURCE=supabase ADMIN_EMAILS= npx next dev -p 3102
 *   3. BASE_URL=http://localhost:3102 MOCK_URL=http://127.0.0.1:54330 npx tsx tests/e2e/simple-forms.ts [module…]
 *
 * Per module: an empty submit is stopped with plain messages; a record made from the required
 * fields only renders on the public page like the others (no empty pills or buttons; working
 * WhatsApp and enquiry buttons); a record with every optional field shows them; editing seeded
 * records changes only the fields edited (a plain re-save changes nothing, and the public page
 * stays byte-identical); slugs are unique and never change on edit; an error keeps what was typed.
 */
import { chromium, type Page } from 'playwright';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3102').replace(/\/$/, '');
const MOCK = (process.env.MOCK_URL ?? 'http://127.0.0.1:54330').replace(/\/$/, '');
const RUN = Date.now().toString(36).slice(-4);
const ONLY = process.argv.slice(2);
const WA = '918940262025';

type Row = Record<string, unknown> & { id: string };
const results: { name: string; ok: boolean }[] = [];
function check(name: string, ok: boolean, detail?: unknown) {
  results.push({ name, ok });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`);
}
async function step(name: string, fn: () => Promise<void>) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (err) {
    check(`${name}: completed without error`, false, err instanceof Error ? err.message.split('\n').slice(0, 3).join(' ') : String(err));
  }
}

const rows = async (table: string): Promise<Row[]> => (await fetch(`${MOCK}/__mock/tables/${table}`)).json();
const html = async (path: string) => (await fetch(`${BASE}${path}`)).text();
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Columns whose value differs between two versions of a row. */
const changed = (a: Row, b: Row) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k]));

let page: Page;
const errors: string[] = [];

async function open(path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
}
async function submit() {
  await page.locator('form.adm-form--simple button[type=submit]').click();
}
/** Submits the New form and waits for the edit page it redirects to; returns the new id. */
async function create(): Promise<string> {
  await Promise.all([page.waitForURL(/\/admin\/[a-z]+\/[0-9a-f-]{36}\?saved=1/, { timeout: 60_000 }), submit()]);
  return page.url().split('/').pop()!.split('?')[0];
}
/** Saves the edit form and waits for the save's own message (not the one already shown). */
async function saveEdit() {
  const before = (await page.locator('form.adm-form--simple').getAttribute('data-nonce')) ?? '';
  await submit();
  await page.waitForFunction((b) => {
    const f = document.querySelector('form.adm-form--simple');
    return !!f && (f.getAttribute('data-nonce') ?? '') !== b;
  }, before, { timeout: 60_000 });
  await page.waitForLoadState('networkidle');
}
const flash = async () => (await page.locator('.adm-flash').first().textContent())?.trim() ?? '';
const errorFor = (name: string) => page.locator(`[data-field="${name}"] .adm-error`).first();

/** Fills a list field (Add / Remove rows). */
async function fillList(name: string, items: string[]) {
  const box = page.locator(`[data-field="${name}"]`);
  for (const text of items) {
    await box.locator('.adm-list-add').click();
    await box.locator(`[name="${name}"]`).last().fill(text);
  }
}
async function fillRows(name: string, rowsIn: Record<string, string>[]) {
  const box = page.locator(`[data-field="${name}"]`);
  for (const r of rowsIn) {
    await box.locator('.adm-list-add').click();
    for (const [k, v] of Object.entries(r)) await box.locator(`[name="${name}.${k}"]`).last().fill(v);
  }
}
/** Uploads photos through a "More photos" field (a 1×1 PNG each). */
async function uploadPhotos(name: string, n: number) {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const box = page.locator(`[data-field="${name}"]`);
  await box.locator('input[type=file]').setInputFiles(Array.from({ length: n }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: png })));
  await box.locator(`input[type=hidden][name="${name}"]`).nth(n - 1).waitFor({ state: 'attached', timeout: 60_000 });
}

/** The public markup has no empty pill, empty button or icon-only list item. */
function noEmptyParts(card: string): string[] {
  const bad: string[] = [];
  if (/<li>\s*<i class="[^"]*"[^>]*><\/i>\s*<\/li>/.test(card)) bad.push('empty pill');
  if (/<(a|button)[^>]*>\s*<\/(a|button)>/.test(card)) bad.push('empty button');
  if (/<span class="[^"]*(badge|tag)[^"]*">\s*<\/span>/.test(card)) bad.push('empty badge');
  if (/alt=""/.test(card) && !/aria-hidden/.test(card)) bad.push('empty image description');
  if (/undefined|null|\[object Object\]/.test(card)) bad.push('undefined/null text');
  return bad;
}
/** The HTML of the card element that contains `marker`. */
function cardAround(doc: string, marker: string, tag = 'article'): string {
  const at = doc.indexOf(marker);
  if (at < 0) return '';
  const start = doc.lastIndexOf(`<${tag}`, at);
  const end = doc.indexOf(`</${tag}>`, at);
  return doc.slice(start, end + tag.length + 3);
}

/** Editing seeded records: a plain re-save and a one-field change. */
async function editExisting(key: string, table: string, field: string, value: string, publicPath: string) {
  const all = await rows(table);
  for (const before of all.slice(0, 3)) {
    const pageBefore = await html(publicPath);
    await open(`/admin/${key}/${before.id}`);
    await saveEdit();
    const after = (await rows(table)).find((r) => r.id === before.id)!;
    check(`${key}/${before.slug ?? before.title ?? before.name}: plain re-save changes nothing in the database`, changed(before, after).length === 0, changed(before, after));
    check(`${key}/${before.slug ?? before.title ?? before.name}: public page byte-identical after a plain re-save`, (await html(publicPath)) === pageBefore);
  }
  const target = all[0];
  await open(`/admin/${key}/${target.id}`);
  await page.locator(`[name="${field}"]`).first().fill(value);
  await saveEdit();
  const after = (await rows(table)).find((r) => r.id === target.id)!;
  check(`${key}: editing "${field}" changes only that column`, same(changed(target, after), [field]), changed(target, after));
  // Put it back as it was (the form is the only writer).
  await open(`/admin/${key}/${target.id}`);
  await page.locator(`[name="${field}"]`).first().fill(String(target[field] ?? ''));
  await saveEdit();
  const restored = (await rows(table)).find((r) => r.id === target.id)!;
  check(`${key}: restored`, changed(target, restored).length === 0, changed(target, restored).map((k) => [k, target[k], restored[k]]));
}

/** Empty submit: stopped in the browser with plain messages, nothing saved; typed text kept. */
async function validation(key: string, table: string, required: Record<string, string>, typeInto: string) {
  const count = (await rows(table)).length;
  await open(`/admin/${key}/new`);
  await page.locator(`[name="${typeInto}"]`).first().fill('Kept text');
  await submit();
  await page.waitForTimeout(300);
  for (const [name, msg] of Object.entries(required)) check(`${key}: "${msg}" under the empty field`, ((await errorFor(name).textContent()) ?? '').trim() === msg);
  check(`${key}: nothing saved while required fields are empty`, (await rows(table)).length === count);
  check(`${key}: typed text kept after the error`, (await page.locator(`[name="${typeInto}"]`).first().inputValue()) === 'Kept text');
}

// ---------------------------------------------------------------------------------------------
const MODULES: Record<string, () => Promise<void>> = {
  async vehicles() {
    await step('Vehicles: validation', () =>
      validation('vehicles', 'vehicles', { name: 'Please add a name', image: 'Please add a photo', seats: 'Please add the number of seats', category_label: 'Please choose a category' }, 'summary'),
    );

    let id = '';
    const name = `Test Urbania ${RUN}`;
    await step('Vehicles: create with required fields only', async () => {
      await open('/admin/vehicles/new');
      await page.fill('[name="name"]', name);
      await page.fill('[name="image"]', '/assets/tempo_traveller.png');
      await page.fill('[name="seats"]', '12');
      await page.selectOption('[name="category_label"]', 'Tempo & Group Bus');
      id = await create();
      check('success message after creating', /Created/.test(await flash()), await flash());
      const r = (await rows('vehicles')).find((x) => x.id === id)!;
      check('slug made from the name', r.slug === `test-urbania-${RUN}`, r.slug);
      check('hidden until "Show on website" is on', r.is_published === false);
      check('pill, buttons and texts filled in', same(r.specs, [{ icon: 'fas fa-user', text: '12 Seats' }]) && r.book_label === `Book ${name}` && r.category === 'group' && r.image_alt === name && same(r.secondary_cta, { label: 'Book Form', href: '/booking' }), r);
      const maxOrder = Math.max(...(await rows('vehicles')).filter((x) => x.id !== id).map((x) => Number(x.sort_order)));
      check('placed last (highest order + 10)', r.sort_order === maxOrder + 10, { order: r.sort_order, maxOrder });
      check('not on the public page while hidden', !(await html('/vehicles')).includes(name));
      await page.check('[name="is_published"]');
      await saveEdit();
      check('success message after saving', (await flash()) === 'Saved. The website is updated.', await flash());
    });
    await step('Vehicles: the new vehicle on the public pages', async () => {
      const doc = await html('/vehicles');
      const card = cardAround(doc, `>${name}</h3>`);
      check('card on /vehicles', !!card);
      check('no empty parts', noEmptyParts(card).length === 0, noEmptyParts(card));
      check('category badge and tab', card.includes('veh-card-badge">Tempo &amp; Group Bus') && card.includes('data-category="tempo-and-group-bus"'));
      check('seat pill', card.includes('<i class="fas fa-user" aria-hidden="true"></i> 12 Seats'));
      check('Book Now opens the enquiry form for this vehicle', card.includes(`data-enquire-service="Vehicle Booking"`) && card.includes(`data-enquire-item="${name}"`));
      check('WhatsApp button uses the Contact settings number and the name', card.includes(`https://wa.me/${WA}?text=`) && decodeURIComponent(card.match(/wa\.me\/\d+\?text=([^"]+)/)?.[1] ?? '').includes(name));
      // (Every published vehicle is offered in the enquiry popup's vehicle list; the home tile is separate.)
      check('no home "Our Fleet" tile (switch off)', !(await html('/')).includes(`<h4>${name}</h4>`));
    });
    await step('Vehicles: home page switch and edit keeps slug', async () => {
      await open(`/admin/vehicles/${id}`);
      await page.fill('[name="name"]', `${name} XL`);
      await page.fill('[name="seats"]', '14');
      await page.check('[name="show_on_home"]');
      await saveEdit();
      const r = (await rows('vehicles')).find((x) => x.id === id)!;
      check('slug unchanged on edit', r.slug === `test-urbania-${RUN}`, r.slug);
      check('automatic pill and texts follow the change', same(r.specs, [{ icon: 'fas fa-user', text: '14 Seats' }]) && r.home_seats_label === '14 Seater' && r.image_alt === `${name} XL`, r);
      const home = cardAround(await html('/'), `<h4>${name} XL</h4>`, 'a');
      check('home "Our Fleet" tile with its own name, photo and seats', !!home && home.includes('14 Seater') && home.includes('tempo_traveller.png') && noEmptyParts(home).length === 0, home.slice(0, 300));
    });
    await step('Vehicles: all optional fields', async () => {
      await open('/admin/vehicles/new');
      await page.fill('[name="name"]', name);
      await page.fill('[name="image"]', '/assets/hycross.png');
      await page.fill('[name="seats"]', '7');
      await page.selectOption('[name="category_label"]', 'MPV');
      await page.fill('[name="summary"]', 'Roomy and comfortable.');
      await fillList('features', ['Air-conditioned', 'Music system']);
      await page.check('[name="show_on_home"]');
      await page.check('[name="is_published"]');
      const id2 = await create();
      const r = (await rows('vehicles')).find((x) => x.id === id2)!;
      check('same name → unique slug with -2', r.slug === `test-urbania-${RUN}-2`, r.slug);
      check('features saved as a list', same(r.features, ['Air-conditioned', 'Music system']), r.features);
      const card = cardAround(await html('/vehicles'), 'Roomy and comfortable.');
      check('description on the card', !!card && noEmptyParts(card).length === 0);
    });
    await step('Vehicles: editing existing vehicles', () => editExisting('vehicles', 'vehicles', 'summary', 'Edited summary.', '/vehicles'));
  },
};

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;');
  page = await ctx.newPage();
  page.on('response', (r) => {
    if (r.status() === 404) errors.push(`404 ${r.url()}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(m.text().slice(0, 300));
  });
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#email', 'admin@mock.test');
  await page.fill('#password', 'mock-password-123');
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/admin/login'), { timeout: 60_000 }), page.click('button[type=submit]')]);

  for (const [key, run] of Object.entries(MODULES)) if (!ONLY.length || ONLY.includes(key)) await run();

  check('no browser console errors', errors.length === 0, errors);
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
