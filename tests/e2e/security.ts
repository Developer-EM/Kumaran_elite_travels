/**
 * End-to-end test of the admin's sign-in security against a real Supabase project and a running
 * production build (npm run build && npm start).
 *
 *   BASE_URL=http://localhost:3000 npm run test:e2e:security
 *   ALLOWLIST_BASE_URL=http://localhost:3001   optional: a second instance started with
 *                                              ADMIN_EMAILS set to some other address
 *
 * Uses throw-away users only (deleted at the end, also on failure), changes no content and sends no
 * email: the links are made with the admin API instead.
 */
import { config } from 'dotenv';
import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, type BrowserContext, type Page } from 'playwright';
import { SESSION_COOKIE, nowSeconds, signToken, type SessionToken } from '../../src/lib/admin/session-token';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const svc = createClient(SB_URL, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const newAnon = () => createClient(SB_URL, PUB, { auth: { persistSession: false } });

const RUN = randomUUID().slice(0, 8);
const START = new Date(Date.now() - 60_000).toISOString();
const mail = (name: string) => `e2e-${name}-${RUN}@example.com`;
const ADMIN = mail('admin');
const USER = mail('user');
const PASSWORD = `E2e-${randomUUID()}`;
const IP_PREFIX = `198.18.${1 + Math.floor(Math.random() * 250)}.`; // reserved for tests: never a real visitor

const ADMIN_PAGES = ['', '/account', '/home', '/about', '/contact', '/enquiries', '/media', '/vehicles', '/packages', '/services', '/gallery', '/destinations', '/testimonials', '/vehicles/new'].map(
  (p) => `/admin${p}`,
);
const ADMIN_API: [string, string][] = [
  ['PUT', 'page-hero/about'],
  ['PUT', 'page-hero/contact'],
  ['POST', 'gallery-bulk'],
  ['POST', 'gallery-bulk/upload'],
  ['PUT', 'gallery-cover'],
  ['PUT', 'gallery-featured'],
  ['PUT', 'hero'],
  ['PUT', 'home-sections'],
  ['POST', 'preview/hero'],
  ['POST', 'preview/page-hero/services'],
  ['PUT', 'site-settings'],
  ['POST', 'upload'],
];
const GENERIC = 'Invalid email or password';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
async function step(name: string, fn: () => Promise<void>) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (err) {
    check('completed without error', false, err instanceof Error ? err.message.split('\n').slice(0, 4).join(' ') : String(err));
  }
}

/** Current 6-digit code of an authenticator app. */
function totp(secret: string, at = Date.now()): string {
  const bits = [...secret.replace(/=+$/, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function main() {
  console.log(`Admin security end-to-end test · ${BASE} · run ${RUN}`);
  const created: string[] = [];
  const browser = await chromium.launch();
  let nextIp = 1;
  const visitor = async (base = BASE): Promise<{ ctx: BrowserContext; page: Page }> => {
    const ctx = await browser.newContext({ baseURL: base, extraHTTPHeaders: { 'x-forwarded-for': IP_PREFIX + nextIp++ } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30_000);
    return { ctx, page };
  };
  const signIn = async (page: Page, email: string, password: string) => {
    await page.goto('/admin/login', { waitUntil: 'networkidle' });
    await page.fill('#email', email);
    await page.fill('#password', password);
    await page.click('button[type=submit]');
  };
  const refused = (page: Page) => page.getByText(GENERIC, { exact: true }).waitFor();
  const inAdmin = (page: Page) => page.waitForURL((u) => u.pathname === '/admin');
  const opens = async (page: Page) => {
    await page.goto('/admin');
    return new URL(page.url()).pathname === '/admin';
  };
  const card = (page: Page, heading: string) => page.locator('.adm-card', { has: page.getByRole('heading', { name: heading }) });
  const link = async (params: Parameters<typeof svc.auth.admin.generateLink>[0]) => {
    const { data, error } = await svc.auth.admin.generateLink(params);
    if (error) throw error;
    const type = params.type.startsWith('email_change') ? 'email_change' : params.type;
    // From the link itself: for email_change_new, Supabase's hashed_token field is not the one that works.
    return `/admin/auth/confirm?type=${type}&token_hash=${new URL(data.properties.action_link).searchParams.get('token')}`;
  };

  let password = PASSWORD;
  try {
    for (const email of [ADMIN, USER]) {
      const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
      if (error) throw error;
      created.push(data.user.id);
    }
    const adminId = created[0];
    const { error: insertError } = await svc.from('admin_users').insert({ user_id: adminId, email: ADMIN });
    if (insertError) throw insertError;

    await step('Signed out', async () => {
      for (const p of ADMIN_PAGES) {
        const r = await fetch(BASE + p, { redirect: 'manual' });
        check(`GET ${p} redirects to the login page`, r.status === 307 && new URL(r.headers.get('location')!, BASE).pathname === '/admin/login', String(r.status));
      }
      for (const [method, p] of ADMIN_API) {
        const r = await fetch(`${BASE}/api/admin/${p}`, { method, headers: { origin: BASE, 'content-type': 'application/json' }, body: '{}' });
        check(`${method} /api/admin/${p} is refused (401)`, r.status === 401, String(r.status));
      }
    });

    await step('Database: nothing is writable with the public key', async () => {
      // Empty rows: refused by Row Level Security (42501) before any other rule is looked at. If a
      // table were open, the missing columns would still keep the row out.
      const tables = ['services', 'packages', 'vehicles', 'places', 'gallery_items', 'testimonials', 'contact_info', 'hero_section', 'page_content', 'seo_meta', 'enquiries', 'admin_users', 'login_attempts'];
      for (const t of tables) {
        const { error } = await newAnon().from(t).insert({});
        check(t, error?.code === '42501', error?.code ?? 'INSERTED');
      }
    });

    await step('Headers', async () => {
      for (const p of ['/', '/packages', '/gallery', '/admin/login']) {
        const h = (await fetch(BASE + p)).headers;
        const ok =
          h.get('strict-transport-security') === 'max-age=31536000; includeSubDomains' &&
          h.get('x-content-type-options') === 'nosniff' &&
          h.get('x-frame-options') === 'DENY' &&
          h.get('referrer-policy') === 'strict-origin-when-cross-origin' &&
          /camera=\(\), microphone=\(\), geolocation=\(\)/.test(h.get('permissions-policy') ?? '') &&
          /default-src 'self'/.test(h.get('content-security-policy') ?? '');
        check(`${p} has the security headers`, ok);
      }
      const r = await fetch(`${BASE}/admin/login`);
      const html = await r.text();
      check('The login page is not stored', /no-store/.test(r.headers.get('cache-control') ?? ''), r.headers.get('cache-control') ?? '');
      check('The login page is not indexed (header and meta)', r.headers.get('x-robots-tag') === 'noindex, nofollow' && /<meta name="robots" content="noindex, nofollow"/.test(html));
    });

    const { ctx, page } = await visitor();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security|hydrat/i.test(m.text())) errors.push(m.text());
    });

    await step('Sign in', async () => {
      await signIn(page, ADMIN, 'wrong-password-123');
      await refused(page);
      check('Wrong password: generic message', true);
      await signIn(page, USER, PASSWORD);
      await refused(page);
      check('Correct password of a non-admin: the same message', !(await opens(page)));
      await signIn(page, mail('nobody'), PASSWORD);
      await refused(page);
      check('Unknown account: the same message', true);
      await page.goto('/admin/login', { waitUntil: 'networkidle' });
      await page.fill('#password', 'abc');
      await page.getByRole('button', { name: 'Show password' }).click();
      check('Show password works', (await page.locator('#password').getAttribute('type')) === 'text');
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/login.png` });
      await signIn(page, ADMIN, PASSWORD);
      await inAdmin(page);
      check('Correct password: signed in', true);
      const cookies = (await ctx.cookies()).filter((c) => c.name.startsWith('sb-') || c.name.startsWith('ket_'));
      const limit = Date.now() / 1000 + 12 * 3600 + 60;
      check('Cookies: HttpOnly, Secure, SameSite=Lax', cookies.length >= 3 && cookies.every((c) => c.httpOnly && c.secure && c.sameSite === 'Lax'));
      check('Sign-in cookies last 12 hours at most', cookies.filter((c) => c.name !== 'ket_device').every((c) => c.expires > 0 && c.expires < limit));
      check('Nothing in localStorage or sessionStorage', await page.evaluate(() => !/eyJ|token/i.test(JSON.stringify({ ...localStorage, ...sessionStorage }))));
      check('Top bar: no email, only View site and Sign out', !(await page.locator('.adm-topbar').innerText()).includes('@') && (await page.locator('.adm-topbar-actions > *').count()) === 2);
      check('Sidebar still names the signed-in admin', (await page.locator('.adm-side-user').innerText()).includes(ADMIN));
    });

    await step('CSRF', async () => {
      const cookie = (await ctx.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
      const send = async (path: string, method: string, origin?: string) => {
        const r = await fetch(BASE + path, { method, headers: { cookie, 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: '{}', redirect: 'manual' });
        return r.status;
      };
      check('API write from another site: 403', (await send('/api/admin/hero', 'PUT', 'https://evil.example')) === 403);
      check('API write without an Origin: 403', (await send('/api/admin/hero', 'PUT')) === 403);
      check('Form sent to the admin from another site: 403', (await send('/admin/account', 'POST', 'https://evil.example')) === 403);
      // "[]" is not a form: refused by validation, so nothing is saved.
      const own = await fetch(`${BASE}/api/admin/upload`, { method: 'POST', headers: { cookie, origin: BASE, 'content-type': 'application/json' }, body: '[]' });
      check('From this site the request gets past the check', own.status !== 401 && own.status !== 403 && own.status !== 200, String(own.status));
    });

    const readToken = async (c: BrowserContext) => {
      const cookie = (await c.cookies()).find((x) => x.name === SESSION_COOKIE)!;
      return { cookie, token: JSON.parse(Buffer.from(cookie.value.split('.')[0], 'base64url').toString()) as SessionToken };
    };
    await step('Session limits', async () => {
      const saved = await ctx.cookies();
      const { cookie: real, token } = await readToken(ctx);
      const withToken = async (change: Partial<SessionToken>) => {
        const v = await visitor();
        await v.ctx.addCookies([...saved.filter((c) => c.name !== SESSION_COOKIE), { ...real, value: await signToken(SESSION_COOKIE, { ...token, ...change }) }]);
        return v;
      };
      const bare = await visitor();
      await bare.ctx.addCookies(saved.filter((c) => c.name !== SESSION_COOKIE));
      check('A Supabase session without the admin cookie: refused', !(await opens(bare.page)));
      const active = await withToken({ l: nowSeconds() - 300 });
      check('Used 5 minutes ago: open, and the idle time starts again', (await opens(active.page)) && (await readToken(active.ctx)).token.l > nowSeconds() - 60);
      const other = await withToken({ s: randomUUID() });
      check('The admin cookie of another session: refused', !(await opens(other.page)));
      for (const x of [bare, active, other]) await x.ctx.close();

      const limits: [string, Partial<SessionToken>][] = [
        ['Idle for 60 minutes', { l: nowSeconds() - 3600 }],
        ['Signed in 12 hours ago', { i: nowSeconds() - 12 * 3600 }],
      ];
      for (const [label, change] of limits) {
        // The check before ended the session.
        await signIn(page, ADMIN, PASSWORD);
        await inAdmin(page);
        const now = await readToken(ctx);
        await ctx.addCookies([{ ...now.cookie, value: await signToken(SESSION_COOKIE, { ...now.token, ...change }) }]);
        const api = await ctx.request.post('/api/admin/upload', { headers: { origin: BASE }, data: '[]' });
        check(`${label}: API 401`, api.status() === 401, String(api.status()));
        await page.goto('/admin/vehicles');
        check(`${label}: pages go to the login, with a notice`, page.url().endsWith('/admin/login?reason=expired') && (await page.getByText('You were signed out for security').isVisible()), page.url());
      }
      await signIn(page, ADMIN, PASSWORD);
      await inAdmin(page);
    });

    await step('Change password', async () => {
      const second = await visitor();
      await signIn(second.page, ADMIN, PASSWORD);
      await inAdmin(second.page);
      await page.goto('/admin/account', { waitUntil: 'networkidle' });
      const form = card(page, 'Change password');
      const submit = async (current: string, next: string, confirm = next) => {
        await form.locator('#current-password').fill(current);
        await form.locator('#new-password').fill(next);
        await form.locator('#confirm-password').fill(confirm);
        await form.getByRole('button', { name: 'Change password' }).click();
      };
      const next = `New-${randomUUID()}`;
      await submit(PASSWORD, 'short');
      await form.locator('#new-password-error', { hasText: 'at least 12' }).waitFor();
      check('Too short: refused, and the error is tied to the field', ((await form.locator('#new-password').getAttribute('aria-describedby')) ?? '').includes('new-password-error'));
      await submit(PASSWORD, 'Password1234');
      await form.locator('#new-password-error', { hasText: 'too common' }).waitFor();
      await submit(PASSWORD, PASSWORD);
      await form.locator('#new-password-error', { hasText: 'different' }).waitFor();
      await submit(PASSWORD, next, `${next}x`);
      await form.locator('#confirm-password-error').waitFor();
      check('Common, unchanged and mistyped passwords: refused', true);
      await submit('wrong-password-123', next);
      await form.locator('#current-password-error', { hasText: 'not correct' }).waitFor();
      check('Wrong current password: refused', true);
      await submit(PASSWORD, next);
      await form.getByText('Password changed. Other devices have been signed out.').waitFor();
      password = next;
      check('Changed; this session stays open', await opens(page));
      check('The other session is signed out', !(await opens(second.page)));
      await signIn(second.page, ADMIN, PASSWORD);
      await refused(second.page);
      check('The old password no longer works', true);
      await signIn(second.page, ADMIN, password);
      await inAdmin(second.page);
      check('The new password works', true);
      await second.ctx.close();
    });

    const changed = mail('changed');
    await step('Change login email', async () => {
      await page.goto('/admin/account', { waitUntil: 'networkidle' });
      const form = card(page, 'Change admin ID');
      const submit = async (email: string, pw: string) => {
        await form.locator('#new-email').fill(email);
        await form.locator('#email-password').fill(pw);
        await form.getByRole('button', { name: 'Send confirmation link' }).click();
      };
      await submit(changed, 'wrong-password-123');
      await form.locator('#email-password-error', { hasText: 'not correct' }).waitFor();
      check('Wrong current password: refused, the typed address is kept', (await form.locator('#new-email').inputValue()) === changed);
      await submit(USER, password);
      await form.locator('#new-email-error').waitFor();
      const text = await form.locator('#new-email-error').innerText();
      check('The address of another account: refused', /already used/.test(text), text);

      // Both made first: making a link starts the change afresh.
      const toNew = await link({ type: 'email_change_new', email: ADMIN, newEmail: changed });
      const toCurrent = await link({ type: 'email_change_current', email: ADMIN, newEmail: changed });
      check('Until the link is opened the old address works', (await newAnon().auth.signInWithPassword({ email: ADMIN, password })).error === null);
      await page.goto(toNew);
      let { data: now } = await svc.auth.admin.getUserById(adminId);
      if (now.user?.email !== changed) {
        // "Secure email change" is on in Supabase: the old address confirms as well.
        check('After the first of two links, the page asks for the other', await page.getByText('Now open the link sent to the other address').isVisible());
        await page.goto(toCurrent);
        ({ data: now } = await svc.auth.admin.getUserById(adminId));
      }
      check('After confirming, the login email is the new one', now.user?.email === changed, now.user?.email);
      const v = await visitor();
      await signIn(v.page, ADMIN, password);
      await refused(v.page);
      check('The old address no longer works', true);
      await signIn(v.page, changed, password);
      await inAdmin(v.page);
      const { data: row } = await svc.from('admin_users').select('email').eq('user_id', adminId).single();
      check('The new address signs in, and admin_users follows', row?.email === changed);
      await v.ctx.close();
    });

    let recovery = '';
    await step('Two-factor authentication', async () => {
      const v = await visitor();
      await signIn(v.page, changed, password);
      await inAdmin(v.page);
      await v.page.goto('/admin/account', { waitUntil: 'networkidle' });
      const form = card(v.page, 'Two-factor authentication');
      await form.locator('#mfa-password').fill(password);
      await form.getByRole('button', { name: 'Enable two-factor authentication' }).click();
      await form.locator('.adm-key').waitFor();
      const secret = await form.locator('.adm-key').innerText();
      check('The QR code is shown', await form.locator('.adm-qr').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth > 0)));
      await form.locator('#mfa-code').fill('000000');
      await form.getByRole('button', { name: 'Switch on' }).click();
      await form.locator('#mfa-code-error').waitFor();
      await form.locator('#mfa-code').fill(totp(secret));
      await form.getByRole('button', { name: 'Switch on' }).click();
      await form.getByText('Save these recovery codes now').waitFor();
      recovery = await form.locator('.adm-codes code').first().innerText();
      check('On, with 8 recovery codes; this session stays open', (await form.locator('.adm-codes code').count()) === 8 && (await opens(v.page)));

      const w = await visitor();
      await signIn(w.page, changed, password);
      await w.page.locator('#code').waitFor();
      check('The password alone does not sign in', (await w.ctx.cookies()).every((c) => c.name !== SESSION_COOKIE));
      await w.page.fill('#code', '000000');
      await w.page.click('button[type=submit]');
      await w.page.getByText('This code is not correct.').waitFor();
      check('Wrong code: refused', true);
      // The next time slot's code: a code cannot be used twice.
      await w.page.fill('#code', totp(secret, Date.now() + 30_000));
      await w.page.click('button[type=submit]');
      await inAdmin(w.page);
      check('Right code: signed in', true);

      const r = await visitor();
      await r.page.goto(await link({ type: 'recovery', email: changed }));
      check('The password reset also asks for the code', await r.page.locator('#code').isVisible());

      const z = await visitor();
      await signIn(z.page, changed, password);
      await z.page.locator('#code').fill(recovery);
      await z.page.click('button[type=submit]');
      await inAdmin(z.page);
      const { data: after } = await svc.auth.admin.getUserById(adminId);
      check('A recovery code signs in and switches two-factor off', !after.user?.factors?.length && !after.user?.app_metadata.ket_recovery);
      for (const x of [v, w, r, z]) await x.ctx.close();
    });

    await step('Forgot password', async () => {
      const v = await visitor();
      await v.page.goto('/admin/login', { waitUntil: 'networkidle' });
      await v.page.getByRole('link', { name: 'Forgot password?' }).click();
      await v.page.waitForURL('**/admin/forgot-password');
      await v.page.waitForLoadState('networkidle');
      await v.page.fill('#email', mail('nobody'));
      await v.page.click('button[type=submit]');
      await v.page.getByText('If this address belongs to an administrator').waitFor();
      check('Unknown address: the neutral answer', true);
      await v.page.goto('/admin/reset-password');
      check('The reset page needs a link', new URL(v.page.url()).pathname === '/admin/forgot-password');
      await v.page.goto(await link({ type: 'recovery', email: USER }));
      check('A non-admin cannot reach the reset page', new URL(v.page.url()).pathname === '/admin/forgot-password');

      const resetLink = await link({ type: 'recovery', email: changed });
      await v.page.goto(resetLink, { waitUntil: 'networkidle' });
      check('The link opens the reset page, without a code in the address', v.page.url() === `${BASE}/admin/reset-password`, new URL(v.page.url()).pathname);
      const next = `Reset-${randomUUID()}`;
      await v.page.fill('#new-password', next);
      await v.page.fill('#confirm-password', next);
      await v.page.click('button[type=submit]');
      await v.page.getByText('Your password has been changed.').waitFor();
      password = next;
      check('Saved; signed out everywhere', !(await opens(v.page)) && !(await opens(page)));
      const again = await visitor();
      await again.page.goto(resetLink);
      check('The link works only once', new URL(again.page.url()).pathname === '/admin/forgot-password');
      await signIn(v.page, changed, password);
      await inAdmin(v.page);
      check('The new password signs in', true);
      await again.page.goto(await link({ type: 'recovery', email: changed }));
      check('A reset link alone does not open the admin', !(await opens(again.page)));
      await v.ctx.close();
      await again.ctx.close();
    });

    await step('Security log and sign out', async () => {
      const v = await visitor();
      await signIn(v.page, changed, password);
      await inAdmin(v.page);
      await v.page.goto('/admin/account', { waitUntil: 'networkidle' });
      const log = await card(v.page, 'Security log').innerText();
      check('The log lists failed sign-ins and changes', ['Failed sign-in', 'Password changed', 'Two-factor authentication switched on', 'Password reset by email'].every((t) => log.includes(t)));
      check('The log holds no password or code', ![PASSWORD, password, recovery].some((p) => p && log.includes(p)));
      for (const width of [390, 768, 1440]) {
        await v.page.setViewportSize({ width, height: 900 });
        check(`The Account page fits ${width} px`, await v.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        if (process.env.SHOTS) await v.page.screenshot({ path: `${process.env.SHOTS}/account-${width}.png`, fullPage: true });
      }
      const old = await v.ctx.cookies();
      await v.page.getByRole('button', { name: 'Sign out' }).click();
      await v.page.waitForURL('**/admin/login');
      check('Signed out, sign-in cookies gone', (await v.ctx.cookies()).every((c) => !c.name.startsWith('sb-') && c.name !== SESSION_COOKIE) && !(await opens(v.page)));
      const thief = await visitor();
      await thief.ctx.addCookies(old);
      check('A copy of the old cookies does not work after sign-out', !(await opens(thief.page)));
      await v.ctx.close();
      await thief.ctx.close();
    });

    await step('Lockout', async () => {
      const known = await visitor();
      await signIn(known.page, changed, password);
      await inAdmin(known.page);
      const v = await visitor();
      for (let i = 0; i < 5; i++) {
        await signIn(v.page, changed, `wrong-password-${i}`);
        await refused(v.page);
      }
      await signIn(v.page, changed, password);
      await v.page.getByText('Too many failed attempts. Please wait 15 minutes').waitFor();
      check('After 5 failures even the right password waits 15 minutes', true);
      const w = await visitor();
      await signIn(w.page, changed, password);
      await w.page.getByText('Too many failed attempts').waitFor();
      check('Also from another address', true);
      await known.page.getByRole('button', { name: 'Sign out' }).click();
      await known.page.waitForURL('**/admin/login');
      await signIn(known.page, changed, password);
      await inAdmin(known.page);
      check("The owner's own browser is not locked out by strangers", true);
      for (const x of [v, w, known]) await x.ctx.close();
    });

    if (process.env.ALLOWLIST_BASE_URL) {
      await step('Allowlist (second instance)', async () => {
        const base = process.env.ALLOWLIST_BASE_URL!.replace(/\/$/, '');
        await svc.from('login_attempts').insert({ key: `email:${changed}`, succeeded: true }); // lifts the lock
        const a = await visitor();
        await signIn(a.page, changed, password);
        await inAdmin(a.page);
        const b = await visitor(base);
        await b.ctx.addCookies(await a.ctx.cookies());
        const api = await b.ctx.request.post('/api/admin/upload', { headers: { origin: base }, data: '[]' });
        check('A live session of an account that is not on the list: API 401', api.status() === 401, String(api.status()));
        check('… pages go to the login', !(await opens(b.page)));
        const c = await visitor(base);
        await signIn(c.page, changed, password);
        await refused(c.page);
        check('… and it cannot sign in', true);
      });
    }

    check('No script, hydration or Content-Security-Policy errors', errors.length === 0, errors.join(' | '));
  } finally {
    await browser.close();
    console.log('\nCleanup');
    for (const id of created) {
      const { error } = await svc.auth.admin.deleteUser(id);
      if (error) console.error(`  ! could not delete test user ${id}: ${error.message}`);
    }
    for (const pattern of [`%-${RUN}@example.com`, `%${IP_PREFIX}%`, 'dev:%', ...created.map((id) => `acct:${id}`)]) {
      await svc.from('login_attempts').delete().gte('created_at', START).like('key', pattern);
    }
    const { count } = await svc.from('admin_users').select('user_id', { count: 'exact', head: true }).in('user_id', created);
    check('Test users removed', count === 0);
  }
  console.log(failures ? `\n${failures} FAILED` : '\nAll passed');
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
