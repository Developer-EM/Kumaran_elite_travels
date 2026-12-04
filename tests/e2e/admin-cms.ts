/**
 * End-to-end test of the admin CMS against a real Supabase project and a running app.
 *
 *   BASE_URL=http://localhost:3000 npm run test:e2e
 *
 * Safe to run against a project with real content:
 *   - snapshots every CMS table first and restores it exactly at the end (also on failure),
 *   - creates a throw-away admin and a throw-away non-admin user, deleted at the end,
 *   - test records are prefixed "E2E" and removed,
 *   - finally checks the 7 public pages are byte-identical to before the run.
 * Needs NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local.
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type Page } from 'playwright';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
if (!SB_URL || !PUB || !SECRET) throw new Error('Missing Supabase variables in .env.local');

const svc = createClient(SB_URL, SECRET, { auth: { persistSession: false } });
const anon = createClient(SB_URL, PUB, { auth: { persistSession: false } });
const RUN = randomUUID().slice(0, 8);
const START = new Date().toISOString();
const PUBLIC_PAGES = ['/', '/about', '/services', '/packages', '/destinations', '/vehicles', '/contact'];
const SINGLETONS = ['contact_info', 'hero_section', 'announcement_bar'];
const KEYED: Record<string, string> = { page_content: 'key', seo_meta: 'page_key' };
const COLLECTION_TABLES = ['services', 'packages', 'vehicles', 'places', 'gallery_items', 'testimonials'];
const ALL_TABLES = [...SINGLETONS, ...Object.keys(KEYED), ...COLLECTION_TABLES];
// 1×1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// ---------------------------------------------------------------------------------------------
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
const strip = (rows: Record<string, unknown>[]) => rows.map(({ updated_at, ...r }) => (void updated_at, r));
const sortKey = (t: string) => (SINGLETONS.includes(t) ? 'id' : (KEYED[t] ?? 'id'));

async function snapshot(): Promise<Record<string, Record<string, unknown>[]>> {
  const snap: Record<string, Record<string, unknown>[]> = {};
  for (const t of ALL_TABLES) {
    const { data, error } = await svc.from(t).select('*').order(sortKey(t));
    if (error) throw new Error(`snapshot ${t}: ${error.message}`);
    snap[t] = data;
  }
  return snap;
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function diffTables(a: Record<string, Record<string, unknown>[]>, b: Record<string, Record<string, unknown>[]>): string[] {
  return ALL_TABLES.filter((t) => !same(strip(a[t]), strip(b[t])));
}

async function restore(snap: Record<string, Record<string, unknown>[]>) {
  for (const t of ALL_TABLES) {
    const key = sortKey(t);
    const { data: now } = await svc.from(t).select(key);
    const keep = new Set(snap[t].map((r) => String(r[key])));
    const extra = (now ?? []).map((r) => String((r as unknown as Record<string, unknown>)[key])).filter((k) => !keep.has(k));
    if (extra.length) await svc.from(t).delete().in(key, extra);
    if (snap[t].length) {
      const { error } = await svc.from(t).upsert(snap[t].map(({ updated_at, ...r }) => (void updated_at, r)));
      if (error) console.error(`  ! restore ${t}: ${error.message}`);
    }
  }
}

async function publicHtml(path: string): Promise<string> {
  const res = await fetch(BASE + path, { cache: 'no-store' });
  return res.text();
}

async function login(page: Page, email: string, password: string) {
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button[type=submit]');
}
const saved = (page: Page) => page.getByText('Saved. The website is updated.').first().waitFor();

/** Clicks a submit button and waits for that submission's server-action response to render. */
/** The hero and announcement editors save through /api/admin/* (fetch) instead of a server action. */
async function submitApi(page: Page, name: string | RegExp, path: string) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === path),
    page.getByRole('button', { name }).click(),
  ]);
}

async function submitForm(page: Page, name: string | RegExp) {
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && 'next-action' in r.request().headers()),
    page.getByRole('button', { name }).click(),
  ]);
  await page.getByRole('button', { name: 'Saving…' }).waitFor({ state: 'detached' });
}

// ---------------------------------------------------------------------------------------------
async function main() {
  console.log(`Admin CMS end-to-end test · ${BASE} · run ${RUN}`);
  const snap = await snapshot();
  const before: Record<string, string> = {};
  for (const p of PUBLIC_PAGES) before[p] = await publicHtml(p);
  const again = await publicHtml('/');
  check('Public pages render deterministically (precondition for the final comparison)', again === before['/']);

  const adminEmail = `e2e-admin-${RUN}@example.com`;
  const userEmail = `e2e-user-${RUN}@example.com`;
  const throttleEmail = `e2e-throttle-${RUN}@example.com`;
  const password = `E2e-${randomUUID()}`;
  const created: string[] = [];
  const uploaded: string[] = [];

  const browser = await chromium.launch();
  try {
    // Users
    for (const email of [adminEmail, userEmail]) {
      const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) throw new Error(`create user: ${error.message}`);
      created.push(data.user.id);
      if (email === adminEmail) {
        const { error: e2 } = await svc.from('admin_users').insert({ user_id: data.user.id, email });
        if (e2) throw new Error(`admin_users: ${e2.message}`);
      }
    }

    await step('Database authorization (Row Level Security)', async () => {
      const ins = await anon.from('services').insert({ slug: `e2e-anon-${RUN}`, title: 'x' });
      check('Anonymous visitor cannot insert content', Boolean(ins.error));
      const upd = await anon.from('hero_section').update({ eyebrow: 'HACKED' }).eq('id', 1).select();
      check('Anonymous visitor cannot update the hero', (upd.data ?? []).length === 0);
      const del = await anon.from('packages').delete().neq('id', '00000000-0000-0000-0000-000000000000').select();
      check('Anonymous visitor cannot delete packages', (del.data ?? []).length === 0);
      for (const t of ['enquiries', 'login_attempts', 'admin_users']) {
        const r = await anon.from(t).select('*').limit(1);
        check(`Anonymous visitor cannot read ${t}`, (r.data ?? []).length === 0);
      }
      const up = await anon.storage.from('media').upload(`uploads/e2e-anon-${RUN}.png`, PNG, { contentType: 'image/png' });
      check('Anonymous visitor cannot upload images', Boolean(up.error));

      const user = createClient(SB_URL, PUB, { auth: { persistSession: false } });
      const si = await user.auth.signInWithPassword({ email: userEmail, password });
      check('Non-admin test user can sign in to Supabase Auth', !si.error);
      const u1 = await user.from('hero_section').update({ eyebrow: 'HACKED' }).eq('id', 1).select();
      check('Signed-in non-admin cannot update the hero', (u1.data ?? []).length === 0);
      const u2 = await user.from('services').insert({ slug: `e2e-user-${RUN}`, title: 'x' });
      check('Signed-in non-admin cannot insert content', Boolean(u2.error));
      const u3 = await user.storage.from('media').upload(`uploads/e2e-user-${RUN}.png`, PNG, { contentType: 'image/png' });
      check('Signed-in non-admin cannot upload images', Boolean(u3.error));
      const hero = await svc.from('hero_section').select('eyebrow').eq('id', 1).single();
      check('Hero unchanged after the attempts', hero.data?.eyebrow === snap.hero_section[0].eyebrow);
    });

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    page.setDefaultTimeout(90_000);
    page.on('dialog', (d) => d.accept());

    await step('Authentication', async () => {
      await page.goto(`${BASE}/admin/vehicles`);
      check('Signed-out visitor is sent to the login page', page.url().endsWith('/admin/login'));
      await login(page, adminEmail, 'wrong-password-123');
      await page.getByText('Incorrect email or password.').waitFor();
      check('Wrong password shows a generic error', true);
      await login(page, userEmail, password);
      await page.getByText('Incorrect email or password.').waitFor();
      check('Valid non-admin account is refused with the same generic error', page.url().endsWith('/admin/login'));
      await login(page, adminEmail, password);
      await page.waitForURL(`${BASE}/admin`);
      await page.getByRole('heading', { name: 'Dashboard' }).waitFor();
      check('Admin signs in and reaches the dashboard', true);
      const cookies = (await ctx.cookies()).filter((c) => c.name.startsWith('sb-'));
      check('Session cookies are HttpOnly', cookies.length > 0 && cookies.every((c) => c.httpOnly), cookies.map((c) => `${c.name}:${c.httpOnly}`).join(','));
      check('Session cookies are SameSite=Lax', cookies.every((c) => c.sameSite === 'Lax'));
    });

    await step('Saving every editor without changes keeps the content identical (lossless forms)', async () => {
      const editors: [string, string][] = [
        ['/admin/home', 'Save hero'],
        ['/admin/home', 'Save block'],
        ['/admin/home', 'Save statistics'],
        ['/admin/announcement', 'Save announcement'],
        ['/admin/contact', 'Save contact details'],
        ['/admin/contact', 'Save Contact page texts'],
        ['/admin/about', 'Save changes'],
      ];
      for (const [path, button] of editors) {
        await page.goto(BASE + path);
        await page.getByRole('button', { name: button }).click();
        await saved(page);
      }
      for (const [key, table] of [
        ['vehicles', 'vehicles'],
        ['packages', 'packages'],
        ['services', 'services'],
        ['gallery', 'gallery_items'],
        ['destinations', 'places'],
      ]) {
        for (const row of snap[table]) {
          await page.goto(`${BASE}/admin/${key}/${row.id}`);
          await submitForm(page, 'Save changes');
          await saved(page);
        }
      }
      const after = await snapshot();
      const changed = diffTables(snap, after);
      check('All seeded records round-trip through the forms unchanged', changed.length === 0, `changed: ${changed.join(', ')}`);
      for (const t of changed)
        for (let i = 0; i < snap[t].length; i++)
          if (!same(strip([snap[t][i]]), strip([after[t][i]]))) {
            const a = strip([snap[t][i]])[0];
            const b = strip([after[t][i]])[0] ?? {};
            const keys = Object.keys(a).filter((k) => !same(a[k], b[k]));
            console.log(`      ${t}[${i}] differs in: ${keys.map((k) => `${k}: ${JSON.stringify(a[k])} → ${JSON.stringify(b[k])}`).join('; ').slice(0, 600)}`);
          }
    });

    const cases = [
      { key: 'vehicles', table: 'vehicles', title: 'name', path: '/vehicles' },
      { key: 'packages', table: 'packages', title: 'title', path: '/packages' },
      { key: 'services', table: 'services', title: 'title', path: '/services' },
      { key: 'destinations', table: 'places', title: 'name', path: '/destinations' },
      { key: 'gallery', table: 'gallery_items', title: 'title', path: '/' },
    ];
    for (const c of cases) {
      await step(`CRUD: ${c.key}`, async () => {
        const name = `E2E ${c.key} ${RUN}`;
        await page.goto(`${BASE}/admin/${c.key}/new`);
        await page.fill(`#f-${c.title}`, name);
        if (c.key !== 'gallery') await page.fill('#f-slug', `e2e-${c.key}-${RUN}`);
        await page.fill('#f-image', '/assets/ooty.jpg');
        await submitForm(page, /^Create /);
        await page.waitForURL(new RegExp(`/admin/${c.key}/[0-9a-f-]{36}\\?saved=1$`));
        const id = page.url().split('/').pop()!.split('?')[0];
        await page.getByText('Created. The website is updated.').waitFor();
        let row = await svc.from(c.table).select('*').eq('id', id).single();
        check('Create: saved to Supabase, hidden by default', row.data?.[c.title] === name && row.data?.is_published === false);
        const hidden = await anon.from(c.table).select('id').eq('id', id);
        check('Create: hidden item not readable with the public key', (hidden.data ?? []).length === 0);
        check('Create: hidden item not on the public page', !(await publicHtml(c.path)).includes(name));

        await page.goto(`${BASE}/admin/${c.key}`);
        const tr = page.locator('tr', { hasText: name });
        await tr.getByRole('button', { name: 'Publish', exact: true }).click();
        await tr.getByRole('button', { name: 'Unpublish', exact: true }).waitFor();
        row = await svc.from(c.table).select('is_published').eq('id', id).single();
        check('Publish: status saved', row.data?.is_published === true);
        check(`Publish: appears on ${c.path}`, (await publicHtml(c.path)).includes(name));

        await page.goto(`${BASE}/admin/${c.key}/${id}`);
        await page.fill(`#f-${c.title}`, `${name} edited`);
        await submitForm(page, 'Save changes');
        await saved(page);
        row = await svc.from(c.table).select('*').eq('id', id).single();
        check('Edit: change saved', row.data?.[c.title] === `${name} edited`);
        check(`Edit: change visible on ${c.path}`, (await publicHtml(c.path)).includes(`${name} edited`));

        await page.goto(`${BASE}/admin/${c.key}`);
        const tr2 = page.locator('tr', { hasText: name });
        await tr2.getByRole('button', { name: 'Unpublish', exact: true }).click();
        await tr2.getByRole('button', { name: 'Publish', exact: true }).waitFor();
        check(`Unpublish: removed from ${c.path}`, !(await publicHtml(c.path)).includes(name));

        await tr2.getByRole('button', { name: 'Delete' }).click();
        await page.waitForURL(new RegExp(`/admin/${c.key}\\?deleted=1$`));
        row = await svc.from(c.table).select('id').eq('id', id).maybeSingle();
        check('Delete: removed from Supabase (after confirmation)', row.data === null);
      });
    }

    await step('Server-side validation', async () => {
      const t = `E2E invalid ${RUN}`;
      await page.goto(`${BASE}/admin/packages/new`);
      await page.fill('#f-title', t);
      await page.fill('#f-slug', 'Bad Slug!');
      await submitForm(page, /^Create /);
      await page.getByText('Please fix the highlighted fields.').waitFor();
      check('Invalid slug rejected with a message', await page.getByText('Lowercase letters, digits and single hyphens only').isVisible());
      check('Missing required image rejected', await page.getByText('Required.').first().isVisible());
      check('Form keeps what was typed after an error', (await page.inputValue('#f-title')) === t);
      await page.fill('#f-slug', String(snap.packages[0].slug));
      await page.fill('#f-image', '/assets/ooty.jpg');
      await page.fill('#f-chips', 'maybe | Hotel');
      await submitForm(page, /^Create /);
      await page.getByText('Please fix the highlighted fields.').waitFor();
      check('Bad structured line rejected (inclusion chip type)', await page.getByText('must be one of yes, no, custom').isVisible());
      await page.fill('#f-chips', '');
      await submitForm(page, /^Create /);
      await page.getByText('This URL slug is already used by another item.').waitFor();
      check('Duplicate slug rejected', true);
      await page.fill('#f-image', 'javascript:alert(1)');
      await submitForm(page, /^Create /);
      await page.getByText('Use an uploaded image or a path starting with / or https://.').waitFor();
      check('javascript: image URL rejected', true);
      const n = await svc.from('packages').select('id', { count: 'exact', head: true }).eq('title', t);
      check('Nothing was stored for invalid submissions', n.count === 0);
    });

    await step('Homepage hero editor + live preview', async () => {
      // Saving each media mode is covered in depth by tests/e2e/hero-announcement.ts.
      await page.goto(`${BASE}/admin/home`);
      const frame = page.frameLocator('iframe[title="Home page preview"]');
      await frame.locator('.home-hero .ket-hero-curve').waitFor();
      const current = String(snap.hero_section[0].media_type ?? 'slideshow');
      const other = current === 'image' ? 'Slideshow' : 'Image';
      await page.locator('label.adm-mode', { hasText: other }).click();
      await frame.locator(`.home-hero--${other.toLowerCase()}`).waitFor();
      check('Preview follows the unsaved media mode', true);
      check('Unsaved change is not live', (await publicHtml('/')).includes(`home-hero--${current}`));
      await page.getByRole('button', { name: 'Tablet' }).click();
      check('Preview device switch (768 px)', (await page.locator('iframe[title="Home page preview"]').evaluate((el) => (el as HTMLElement).style.width)) === '768px');
      const font = await frame.locator('.stats-strip').evaluate((el) => getComputedStyle(el).backgroundColor);
      check('Preview uses the real site stylesheet (black statistics strip)', font === 'rgb(0, 0, 0)', font);
      await page.goto(`${BASE}/admin/home`);
      await page.locator('label.adm-mode', { hasText: 'Image' }).click();
      await page.locator('.adm-image input.adm-input').first().fill('not-a-url');
      await page.getByRole('button', { name: 'Save hero' }).click();
      await page.locator('.adm-toast--err').waitFor();
      check('Invalid image link rejected, nothing saved', (await publicHtml('/')).includes(`home-hero--${current}`));
    });

    await step('Announcement bar', async () => {
      const msg = `E2E announcement ${RUN}`;
      await page.goto(`${BASE}/admin/announcement`);
      await page.getByLabel('Show the announcement bar').check();
      await page.fill('#ann-text', '');
      await submitApi(page, 'Save announcement', '/api/admin/announcement');
      await page.getByText('Write a message, or switch the bar off.').waitFor();
      check('Switching on without a message is rejected', true);
      await page.fill('#ann-text', msg);
      await submitApi(page, 'Save announcement', '/api/admin/announcement');
      await saved(page);
      const live = await publicHtml('/about');
      check('Bar shows on public pages', live.includes('ket-announcement') && live.includes(msg));
      const tomorrow = new Date(Date.now() + 86400_000 + 5.5 * 3600_000).toISOString().slice(0, 16);
      await page.fill('#ann-starts-at', tomorrow);
      await submitApi(page, 'Save announcement', '/api/admin/announcement');
      await saved(page);
      check('Scheduled for tomorrow: not shown yet', !(await publicHtml('/')).includes(msg));
      await page.fill('#ann-starts-at', '');
      await page.getByLabel('Show the announcement bar').uncheck();
      await submitApi(page, 'Save announcement', '/api/admin/announcement');
      await saved(page);
      check('Switched off: hidden', !(await publicHtml('/')).includes('ket-announcement'));
    });

    await step('Contact settings', async () => {
      const original = String(snap.contact_info[0].email);
      const email = `e2e-${RUN}@example.com`;
      await page.goto(`${BASE}/admin/contact`);
      await page.fill('#info-whatsapp-number', '12ab');
      await submitForm(page, 'Save contact details');
      await page.getByText('Digits only, with country code').waitFor();
      check('Invalid WhatsApp number rejected', true);
      await page.goto(`${BASE}/admin/contact`);
      await page.fill('#info-email', email);
      await submitForm(page, 'Save contact details');
      await saved(page);
      const pages = await Promise.all(['/', '/contact', '/vehicles'].map(publicHtml));
      check('New email used on every page (header data, footer, contact page)', pages.every((h) => h.includes(`data-email="${email}"`)) && pages[1].includes(`mailto:${email}`));
      check('Old email no longer in contact links or page data', !pages[1].includes(`mailto:${original}`) && !pages[1].includes(`data-email="${original}"`));
      await page.fill('#info-email', original);
      await submitForm(page, 'Save contact details');
      await saved(page);
      check('Email restored', (await publicHtml('/contact')).includes(`mailto:${original}`));
    });

    await step('About page', async () => {
      const t = `E2E story ${RUN}`;
      await page.goto(`${BASE}/admin/about`);
      const original = await page.inputValue('#f-story-title');
      await page.fill('#f-story-title', t);
      await submitForm(page, 'Save changes');
      await saved(page);
      check('About change visible on /about', (await publicHtml('/about')).includes(t));
      await page.fill('#f-story-title', original);
      await submitForm(page, 'Save changes');
      await saved(page);
      check('About restored', !(await publicHtml('/about')).includes(t));
    });

    await step('Image upload, use and protected deletion', async () => {
      await page.goto(`${BASE}/admin/gallery/new`);
      await page.locator('input[type=file]').setInputFiles({ name: 'not-an-image.png', mimeType: 'image/png', buffer: Buffer.from('hello, not an image') });
      await page.getByText('Only JPEG, PNG, WebP or AVIF images can be uploaded.').waitFor();
      check('Non-image file disguised as .png is rejected', true);
      await page.locator('input[type=file]').setInputFiles({ name: 'e2e.png', mimeType: 'image/png', buffer: PNG });
      await page.waitForFunction(() => (document.querySelector('#f-image') as HTMLInputElement | null)?.value.includes('/storage/v1/object/public/media/uploads/'));
      const url = await page.inputValue('#f-image');
      const path = url.split('/media/')[1];
      uploaded.push(path);
      check('Upload stored in Supabase Storage and URL filled in', Boolean(path));
      const fetched = await fetch(url);
      check('Uploaded image is publicly reachable', fetched.ok && fetched.headers.get('content-type') === 'image/png');
      const title = `E2E upload ${RUN}`;
      await page.fill('#f-title', title);
      await page.getByLabel('Published (visible on the public website)').check();
      await submitForm(page, /^Create /);
      await page.waitForURL(/\?saved=1$/);
      const id = page.url().split('/').pop()!.split('?')[0];
      check('Gallery item with uploaded image appears in the home page gallery', (await publicHtml('/')).includes(url));

      await page.goto(`${BASE}/admin/media`);
      const fig = page.locator('figure', { has: page.locator(`input[value="${url}"]`) });
      await fig.waitFor();
      check('Image listed in the media library', true);
      await fig.getByRole('button', { name: 'Delete' }).click();
      await page.getByText('That image is still used on the website').waitFor();
      check('Image in use cannot be deleted', (await svc.storage.from('media').list('uploads', { search: path.split('/')[1] })).data?.length === 1);

      await page.goto(`${BASE}/admin/gallery/${id}`);
      await page.getByRole('button', { name: /^Delete / }).click();
      await page.waitForURL(/\?deleted=1$/);
      await page.goto(`${BASE}/admin/media`);
      await page.locator('figure', { has: page.locator(`input[value="${url}"]`) }).getByRole('button', { name: 'Delete' }).click();
      await page.waitForURL(/\/admin\/media\?deleted=1$/);
      const left = await svc.storage.from('media').list('uploads', { search: path.split('/')[1] });
      check('Unused image deleted from storage', (left.data ?? []).length === 0);
      if ((left.data ?? []).length === 0) uploaded.pop();
    });

    await step('Expired session cannot save', async () => {
      await page.goto(`${BASE}/admin/about`);
      await page.fill('#f-story-title', `E2E after logout ${RUN}`);
      await ctx.clearCookies();
      await submitForm(page, 'Save changes');
      await page.waitForURL(`${BASE}/admin/login`);
      const doc = await svc.from('page_content').select('data').eq('key', 'about').single();
      check('Save without a session is refused and nothing is stored', !JSON.stringify(doc.data).includes('after logout'));
    });

    await step('Logout', async () => {
      await login(page, adminEmail, password);
      await page.waitForURL(`${BASE}/admin`);
      await submitForm(page, 'Sign out');
      await page.waitForURL(`${BASE}/admin/login`);
      await page.goto(`${BASE}/admin`);
      check('After sign-out the admin is locked again', page.url().endsWith('/admin/login'));
    });

    await step('Login throttling', async () => {
      for (let i = 0; i < 5; i++) {
        await login(page, throttleEmail, `wrong-${i}-password`);
        await page.getByText('Incorrect email or password.').waitFor();
      }
      await login(page, throttleEmail, 'wrong-again-password');
      await page.getByText('Too many failed attempts').waitFor();
      check('6th failed attempt within 15 minutes is blocked', true);
    });

    await ctx.close();
  } finally {
    // Cleanup — always runs.
    console.log('\nCleanup');
    await restore(snap);
    if (uploaded.length) await svc.storage.from('media').remove(uploaded);
    for (const id of created) await svc.auth.admin.deleteUser(id);
    await svc
      .from('login_attempts')
      .delete()
      .gte('created_at', START)
      .or(`key.like.email:e2e-%${RUN}@example.com,key.like.ip:%`);

    // Restoring through the secret key does not clear the app's content cache: do one no-op
    // save through the admin (as a fresh temporary admin) so the public pages re-read the DB.
    const email = `e2e-flush-${RUN}@example.com`;
    const { data: u } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
    if (u?.user) {
      await svc.from('admin_users').insert({ user_id: u.user.id, email });
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      page.setDefaultTimeout(90_000);
      try {
        await login(page, email, password);
        await page.waitForURL(`${BASE}/admin`);
        await page.goto(`${BASE}/admin/announcement`);
        await submitApi(page, 'Save announcement', '/api/admin/announcement');
        await saved(page);
      } finally {
        await ctx.close();
        await restore(snap);
        await svc.auth.admin.deleteUser(u.user.id);
        await svc.from('login_attempts').delete().gte('created_at', START).like('key', `email:e2e-flush-${RUN}%`);
      }
    }
    await browser.close();
  }

  console.log('\nFinal state');
  const finalSnap = await snapshot();
  const changed = diffTables(snap, finalSnap);
  check('Database content identical to the snapshot', changed.length === 0, changed.join(', '));
  const { data: leftovers } = await svc.from('admin_users').select('email').like('email', `e2e-%${RUN}%`);
  check('Temporary users removed', (leftovers ?? []).length === 0);
  for (const p of PUBLIC_PAGES) check(`Public page ${p} byte-identical to before the run`, (await publicHtml(p)) === before[p]);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
