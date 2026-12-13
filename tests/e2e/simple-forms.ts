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
/** Types into a field and makes sure it holds exactly that value (a fresh page may still be hydrating). */
async function setValue(selector: string, value: string) {
  const el = page.locator(selector).first();
  for (let i = 0; i < 5; i++) {
    await el.fill(value);
    await page.waitForTimeout(150);
    if ((await el.inputValue()) === value) return;
  }
  throw new Error(`could not set ${selector}`);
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
  const urls = await box.locator(`input[type=hidden][name="${name}"]`).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check(`${n} photos uploaded and listed`, urls.length === n && urls.every((u) => u.includes('/storage/v1/object/public/media/uploads/')), urls);
  // The mock's Storage is http://127.0.0.1 (real Supabase is https, which the server requires):
  // save site photos in their place.
  await box.locator(`input[type=hidden][name="${name}"]`).evaluateAll((els) => els.forEach((e, i) => ((e as HTMLInputElement).value = ['/assets/ooty.jpg', '/assets/kodaikanal.jpg', '/assets/madurai.jpg'][i % 3])));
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
  await setValue(`[name="${field}"]`, value);
  await saveEdit();
  const after = (await rows(table)).find((r) => r.id === target.id)!;
  check(`${key}: editing "${field}" changes only that column`, same(changed(target, after), [field]), changed(target, after));
  // Put it back as it was (the form is the only writer).
  await open(`/admin/${key}/${target.id}`);
  await setValue(`[name="${field}"]`, String(target[field] ?? ''));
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
  async packages() {
    await step('Packages: validation', () =>
      validation(
        'packages',
        'packages',
        { title: 'Please add a title', image: 'Please add a photo', duration_label: 'Please add the duration', category: 'Please choose a category', price_text: 'Please add a price, or write "On request"' },
        'summary',
      ),
    );
    const title = `Test Yercaud ${RUN}`;
    const slug = `test-yercaud-${RUN}`;
    await step('Packages: create with required fields only, publish', async () => {
      await open('/admin/packages/new');
      await page.fill('[name="title"]', title);
      await page.fill('[name="image"]', '/assets/nilgiri.jpg');
      await page.fill('[name="duration_label"]', '2 Days / 1 Night');
      await page.selectOption('[name="category"]', 'hills');
      await page.fill('[name="price_text"]', 'From Rs. 4,500');
      await page.check('[name="is_published"]');
      const id = await create();
      check('success message after creating (published)', /now on the website/.test(await flash()), await flash());
      const r = (await rows('packages')).find((x) => x.id === id)!;
      check('slug from the title', r.slug === slug, r.slug);
      check('badge, highlights and enquiry texts filled in', r.category_label === 'Hill Station' && (r.meta as unknown[]).length === 2 && r.enquire_service === 'Tour Package' && r.image_alt === title, r);
      check('SEO left to the automatic title/description/photo', r.seo_title === null && r.seo_description === null && r.og_image === null);
    });
    await step('Packages: the new package on the public pages', async () => {
      const list = await html('/packages');
      const card = cardAround(list, `>${title}</a></h3>`);
      check('card on /packages under the Hill Stations tab', !!card && card.includes('data-category="hills"'));
      check('no empty parts on the card', noEmptyParts(card).length === 0, noEmptyParts(card));
      check('badges, highlights and price', card.includes('package-category-badge">Hill Station') && card.includes('2 Days / 1 Night') && card.includes('Flexible Group Size') && card.includes('From Rs. 4,500'));
      check('Enquire opens the enquiry form for this package', card.includes('data-enquire-service="Tour Package"') && card.includes(`data-enquire-item="${title}"`));
      const detail = await html(`/packages/${slug}`);
      check('package page renders', detail.includes(`<h1 class="pkd-title">${title}</h1>`));
      const main = detail.slice(detail.indexOf('<main'), detail.indexOf('</main>'));
      check('no empty parts on the package page', noEmptyParts(main.slice(0, main.indexOf('pkd-more'))).length === 0, noEmptyParts(main));
      check('no empty sections (no plan, no inclusions given)', !main.includes('pkd-days') && !main.includes('pkd-incl'));
      check('WhatsApp button with the number and the title', main.includes(`https://wa.me/${WA}?text=`) && decodeURIComponent(main.match(/wa\.me\/\d+\?text=([^"]+)/)?.[1] ?? '').includes(title));
      check('SEO title, description and share image built automatically', detail.includes(`<title>${title} | Tour Packages | Kumaran Elite Travels</title>`) && /og:image" content="[^"]*nilgiri\.jpg/.test(detail));
      check('not on the home page (switch off)', !(await html('/')).includes(`/packages/${slug}"`));
    });
    await step('Packages: all optional fields', async () => {
      await open('/admin/packages/new');
      await page.fill('[name="title"]', title);
      await page.fill('[name="image"]', '/assets/munnar.jpg');
      await page.fill('[name="duration_label"]', '3 Days / 2 Nights');
      await page.selectOption('[name="category"]', 'coastal');
      await page.fill('[name="price_text"]', 'On request');
      await page.fill('[name="summary"]', 'A short summary for the card.');
      await page.fill('[name="description"]', 'First paragraph.\n\nSecond paragraph.');
      await fillList('inclusions', ['Hotel stay', 'Breakfast']);
      await fillList('exclusions', ['Entry tickets']);
      await fillRows('itinerary', [{ title: 'Arrive', description: 'Check in and rest.' }, { title: 'Lake', description: '' }]);
      await uploadPhotos('gallery', 2);
      await page.check('[name="show_on_home"]');
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('packages')).find((x) => x.id === id)!;
      check('same title → unique slug with -2', r.slug === `${slug}-2`, r.slug);
      check('day-wise plan numbered automatically', same(r.itinerary, [{ day: 1, title: 'Arrive', description: 'Check in and rest.' }, { day: 2, title: 'Lake' }]), r.itinerary);
      check('lists and photos saved', same(r.inclusions, ['Hotel stay', 'Breakfast']) && same(r.exclusions, ['Entry tickets']) && (r.gallery as string[]).length === 2, r);
      const detail = await html(`/packages/${slug}-2`);
      check('overview paragraphs', detail.includes('<p>First paragraph.</p>') && detail.includes('<p>Second paragraph.</p>'));
      check('included / not included', detail.includes('Hotel stay') && detail.includes('Entry tickets'));
      check('day-wise plan', detail.includes('<span class="pkd-day-num">Day 2</span>') && detail.includes('<h3>Lake</h3>'));
      check('more photos as thumbnails', (detail.match(/class="pkd-thumb"/g) ?? []).length === 3);
      check('SEO description from the short description', detail.includes('content="A short summary for the card."'));
      check('on the home page', (await html('/')).includes(`/packages/${slug}-2"`));
    });
    await step('Packages: editing existing packages', () => editExisting('packages', 'packages', 'summary', 'Edited summary.', '/packages'));
  },
  async services() {
    await step('Services: validation', () =>
      validation('services', 'services', { title: 'Please add a title', image: 'Please add a photo', summary: 'Please add a short description', categories: 'Please choose at least one category' }, 'description'),
    );
    const title = `Test Wedding Cars ${RUN}`;
    const slug = `test-wedding-cars-${RUN}`;
    await step('Services: create with required fields only, publish', async () => {
      await open('/admin/services/new');
      await page.fill('[name="title"]', title);
      await page.fill('[name="image"]', '/assets/sedan.jpg');
      await page.fill('[name="summary"]', 'Decorated cars with drivers for weddings.');
      await page.check('[name="categories"][value="group"]');
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('services')).find((x) => x.id === id)!;
      check('slug from the title', r.slug === slug, r.slug);
      check('tag, buttons and image description filled in', r.tag_label === 'Corporate & Groups' && r.image_alt === title && same(r.primary_cta, { label: 'Book Now', href: '/booking' }) && (r.secondary_cta as { label: string }).label === 'Enquire', r);
      check('listed on the Services page, not on the home page', r.show_on_services_page === true && r.show_on_home === false);
    });
    await step('Services: the new service on the public page', async () => {
      const doc = await html('/services');
      const card = cardAround(doc, `id="svc-${slug}"`);
      check('card on /services under the Group filter', !!card && card.includes('data-category="group"'));
      check('no empty parts', noEmptyParts(card).length === 0, noEmptyParts(card));
      check('tag and image description', card.includes('service-card-tag">Corporate &amp; Groups') && card.includes(`alt="${title}"`));
      check('Book Now opens the booking page', card.includes('href="/booking" class="btn-pill-primary">Book Now</a>'));
      check('Enquire opens the enquiry form', card.includes('data-enquire-service="Tourist Bus / Tempo Traveller"') && card.includes(`I would like to know more about ${title}.`));
      check('no key points list items when none were given', !/<li><i class="fas fa-check"><\/i>\s*<\/li>/.test(card));
    });
    await step('Services: all optional fields', async () => {
      await open('/admin/services/new');
      await page.fill('[name="title"]', title);
      await page.fill('[name="image"]', '/assets/hero_vehicle.jpg');
      await page.fill('[name="summary"]', 'Second one.');
      await page.check('[name="categories"][value="taxi"]');
      await page.check('[name="categories"][value="tours"]');
      await fillList('points', ['24/7 pickups', 'Clean AC cars']);
      await page.fill('[name="description"]', 'Longer text.');
      await uploadPhotos('gallery', 1);
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('services')).find((x) => x.id === id)!;
      check('same title → unique slug with -2', r.slug === `${slug}-2`, r.slug);
      check('description and photos saved', r.description === 'Longer text.' && (r.gallery as string[]).length === 1);
      const card = cardAround(await html('/services'), `id="svc-${slug}-2"`);
      check('key points shown with ticks', card.includes('<li><i class="fas fa-check"></i> 24/7 pickups</li>') && card.includes('Clean AC cars'));
      check('in both the Taxi and Tours filters', card.includes('data-category="taxi tours"'));
    });
    await step('Services: editing existing services', () => editExisting('services', 'services', 'summary', 'Edited summary.', '/services'));
  },
  async destinations() {
    await step('Destinations: validation', () =>
      validation('destinations', 'places', { name: 'Please add a name', image: 'Please add a photo', summary: 'Please add a short description', categories: 'Please choose at least one category' }, 'description'),
    );
    const name = `Test Yercaud ${RUN}`;
    const slug = `test-yercaud-${RUN}`;
    await step('Destinations: create with required fields only, publish', async () => {
      await open('/admin/destinations/new');
      await page.fill('[name="name"]', name);
      await page.fill('[name="image"]', '/assets/nilgiri.jpg');
      await page.fill('[name="summary"]', 'Quiet hill town with coffee estates.');
      await page.check('[name="categories"][value="hills"]');
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('places')).find((x) => x.id === id)!;
      check('slug from the name', r.slug === slug, r.slug);
      check('buttons and image description filled in', r.image_alt === name && same(r.primary_cta, { label: 'View Packages', href: '/packages' }) && (r.secondary_cta as { enquire: { message: string } }).enquire.message === `I would like to plan a trip to ${name}.`, r);
    });
    await step('Destinations: the new destination on the public page', async () => {
      const card = cardAround(await html('/destinations'), `id="dest-${slug}"`);
      check('card on /destinations under Hill Stations', !!card && card.includes('data-category="hills"'));
      check('no empty parts', noEmptyParts(card).length === 0, noEmptyParts(card));
      check('View Packages and Enquire buttons', card.includes('href="/packages" class="btn-pill-primary">View Packages</a>') && card.includes('data-enquire-service="Round Trip / Outstation"') && card.includes(`data-enquire-item="${name}"`));
      check('not in the home collage (not featured)', !(await html('/')).includes(`/destinations#dest-${slug}"`));
    });
    await step('Destinations: all optional fields (featured)', async () => {
      await open('/admin/destinations/new');
      await page.fill('[name="name"]', name);
      await page.fill('[name="image"]', '/assets/coimbatore.jpg');
      await page.fill('[name="summary"]', 'Second one.');
      await page.check('[name="categories"][value="sacred"]');
      await page.fill('[name="kicker"]', 'Jewel of the South • Shevaroys');
      await page.check('[name="is_featured"]');
      await page.fill('[name="description"]', 'Longer text.');
      await uploadPhotos('gallery', 1);
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('places')).find((x) => x.id === id)!;
      check('same name → unique slug with -2', r.slug === `${slug}-2`, r.slug);
      check('home subtitle from the caption, placed last in the collage', r.tagline === 'Jewel of the South' && Number(r.featured_sort_order) > 0, r);
      const card = cardAround(await html('/destinations'), `id="dest-${slug}-2"`);
      check('caption above the name', card.includes('<span>Jewel of the South • Shevaroys</span>'));
      const home = cardAround(await html('/'), `/destinations#dest-${slug}-2"`, 'a');
      check('in the home "Top Destinations" collage with its subtitle', home.includes(`<h3>${name}</h3><span>Jewel of the South</span>`), home.slice(0, 300));
    });
    await step('Destinations: editing existing destinations', () => editExisting('destinations', 'places', 'summary', 'Edited summary.', '/destinations'));
  },
  async gallery() {
    await step('Gallery: validation', () => validation('gallery', 'gallery_items', { image: 'Please add a photo' }, 'title'));
    await step('Gallery: photo only, published', async () => {
      await open('/admin/gallery/new');
      await page.fill('[name="image"]', '/assets/heritage.jpg');
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('gallery_items')).find((x) => x.id === id)!;
      const others = (await rows('gallery_items')).filter((x) => x.id !== id).map((x) => Number(x.sort_order));
      check('placed last (highest order + 10)', r.sort_order === Math.max(...others) + 10, r.sort_order);
      const doc = await html('/gallery');
      const tile = cardAround(doc, 'data-full="/assets/heritage.jpg"', 'figure');
      check('on the Gallery page', !!tile);
      check('no empty title over the photo', !tile.includes('gl-caption'));
      check('not in the home gallery (not featured)', !(await html('/')).includes('"image":"/assets/heritage.jpg"'));
    });
    await step('Gallery: all optional fields', async () => {
      await open('/admin/gallery/new');
      await page.fill('[name="image"]', '/assets/hero_bg_2.jpg');
      await page.fill('[name="title"]', `Test Lake ${RUN}`);
      await page.fill('[name="caption"]', 'Boating at sunset.');
      await page.check('[name="show_in_home_carousel"]');
      await page.check('[name="is_published"]');
      await create();
      const tile = cardAround(await html('/gallery'), 'data-full="/assets/hero_bg_2.jpg"', 'figure');
      check('title over the photo, caption in the viewer', tile.includes(`<figcaption class="gl-caption">Test Lake ${RUN}</figcaption>`) && tile.includes('data-caption="Boating at sunset."'));
      check('in the home gallery (featured)', (await html('/')).includes(`"title":"Test Lake ${RUN}"`));
    });
    await step('Gallery: editing existing photos', () => editExisting('gallery', 'gallery_items', 'caption', 'Edited caption.', '/gallery'));
  },
  async testimonials() {
    await step('Reviews: validation', async () => {
      await open('/admin/testimonials/new');
      await submit();
      await page.waitForTimeout(300);
      check('"Please add the customer\'s name"', ((await errorFor('name').textContent()) ?? '').trim() === "Please add the customer's name");
      check('"Please add the review text"', ((await errorFor('text').textContent()) ?? '').trim() === 'Please add the review text');
      check('rating starts at 5 stars (no error)', (await page.inputValue('[name="rating"]')) === '5' && (await errorFor('rating').count()) === 0);
    });
    await step('Reviews: required fields only, published', async () => {
      await open('/admin/testimonials/new');
      await page.fill('[name="name"]', `Test Reviewer ${RUN}`);
      await page.fill('[name="text"]', 'Great driver, clean car.');
      await page.check('[name="is_published"]');
      const id = await create();
      const r = (await rows('testimonials')).find((x) => x.id === id)!;
      const others = (await rows('testimonials')).filter((x) => x.id !== id).map((x) => Number(x.sort_order));
      check('placed last', r.sort_order === Math.max(...others) + 10, r.sort_order);
      const doc = await html('/');
      const at = doc.indexOf(`Test Reviewer ${RUN}`);
      const card = doc.slice(doc.lastIndexOf('<div class="review-card">', at), doc.indexOf('</p>', at) + 4);
      check('on the home page with initial and 5 stars', card.includes('review-card-avatar--initial') && card.includes('★★★★★') && card.includes('Great driver, clean car.'));
    });
    await step('Reviews: editing existing reviews', () => editExisting('testimonials', 'testimonials', 'text', 'Edited review.', '/'));
  },
  async settings() {
    const pages = ['/', '/about', '/contact', '/vehicles', '/packages'];
    const snapshot = async () => Object.fromEntries(await Promise.all(pages.map(async (p) => [p, await html(p)] as const)));
    const doc = async (key: string) => (await rows('page_content')).find((r) => r.key === key)!.data;
    /** Clicks the save button of the form whose button has this text, and waits for its answer. */
    async function saveForm(button: string) {
      const form = page.locator('form.adm-form--simple', { has: page.locator(`button[type=submit]:has-text("${button}")`) });
      const before = (await form.getAttribute('data-nonce')) ?? '';
      await form.locator('button[type=submit]').click();
      await page.waitForFunction(
        ([text, b]) => [...document.querySelectorAll('form.adm-form--simple')].some((f) => f.querySelector('button[type=submit]')?.textContent?.includes(text) && (f.getAttribute('data-nonce') ?? '') !== b),
        [button, before] as const,
        { timeout: 60_000 },
      );
      await page.waitForLoadState('networkidle');
    }
    await step('Contact settings: plain re-save changes nothing', async () => {
      const before = (await rows('contact_info'))[0];
      const pagesBefore = await snapshot();
      await open('/admin/contact');
      await saveForm('Save contact details');
      const after = (await rows('contact_info'))[0];
      check('contact details unchanged in the database (incl. opening hours code and country)', changed(before, after).length === 0, changed(before, after));
      const pagesAfter = await snapshot();
      for (const p of pages) check(`${p} byte-identical`, pagesAfter[p] === pagesBefore[p]);
      await saveForm('Save Contact page texts');
      check('Contact page texts unchanged', same(await doc('contact'), (await doc('contact'))) && (await html('/contact')) === pagesBefore['/contact']);
    });
    await step('Contact settings: phone list and validation', async () => {
      const before = (await rows('contact_info'))[0];
      await open('/admin/contact');
      const box = page.locator('[data-field="phones"]').first();
      await box.locator('.adm-list-add').click();
      await box.locator('[name="phones.display"]').last().fill('+91 99999 00000');
      await setValue('[name="whatsapp_number"]', '91 89402');
      await saveForm('Save contact details');
      check('wrong WhatsApp number: plain message, nothing saved', ((await errorFor('whatsapp_number').textContent()) ?? '').includes('digits only') && changed(before, (await rows('contact_info'))[0]).length === 0);
      check('typed phone kept after the error', (await page.locator('[name="phones.display"]').last().inputValue()) === '+91 99999 00000');
      await setValue('[name="whatsapp_number"]', String(before.whatsapp_number));
      await saveForm('Save contact details');
      const after = (await rows('contact_info'))[0];
      check('only the phone list changed; dial number filled in', same(changed(before, after), ['phones']) && same((after.phones as unknown[]).at(-1), { display: '+91 99999 00000', tel: '+919999900000' }), after.phones);
      // Remove it again.
      await open('/admin/contact');
      await page.locator('[data-field="phones"] .adm-rows-item').last().locator('button:has-text("Remove")').click();
      await saveForm('Save contact details');
      check('restored', changed(before, (await rows('contact_info'))[0]).length === 0);
    });
    await step('About page: plain re-save keeps icons; a new reason gets a tick icon', async () => {
      const before = await doc('about');
      const aboutBefore = await html('/about');
      await open('/admin/about');
      await saveForm('Save changes');
      check('About document unchanged (icons kept)', same(await doc('about'), before));
      check('/about byte-identical', (await html('/about')) === aboutBefore);
      const box = page.locator('[data-field="why.pillars"]');
      await box.locator('.adm-list-add').click();
      await box.locator('[name="why.pillars.title"]').last().fill(`Test reason ${RUN}`);
      await box.locator('[name="why.pillars.text"]').last().fill('Always on time.');
      await saveForm('Save changes');
      const pillars = (await doc('about') as { why: { pillars: unknown[] } }).why.pillars;
      check('new reason saved with a default icon', same(pillars.at(-1), { icon: 'fas fa-check', title: `Test reason ${RUN}`, text: 'Always on time.' }), pillars.at(-1));
      check('shown on /about', (await html('/about')).includes(`Test reason ${RUN}`));
      await open('/admin/about');
      await page.locator('[data-field="why.pillars"] .adm-rows-item').last().locator('button:has-text("Remove")').click();
      await saveForm('Save changes');
      check('restored', same(await doc('about'), before));
    });
  },
};

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;');
  page = await ctx.newPage();
  page.on('response', (r) => {
    if (r.status() === 404) errors.push(`404 ${r.url()}`);
    // Thumbnails of photos in the mock's http Storage (the image optimizer accepts the real https host only).
    else if (r.status() >= 400 && !decodeURIComponent(r.url()).includes('url=http://127.0.0.1')) errors.push(`${r.status()} ${r.url()}`);
  });
  page.on('console', (m) => {
    // Known before this change (baseline): the About page banner editor's highlight ids differ between
    // server and browser (components/admin/PageHeroEditor.tsx), a dev-only hydration warning.
    if (m.type() === 'error' && /A tree hydrated/.test(m.text()) && page.url().includes('/admin/about')) return;
    if (m.type() === 'error' && !/status of (404|400)/.test(m.text())) errors.push(m.text().slice(0, 300));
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
