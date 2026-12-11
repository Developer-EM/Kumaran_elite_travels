/**
 * Admin performance measurement (docs/ADMIN_PERF_BASELINE.md, docs/ADMIN_PERF_AFTER.md).
 *
 *   1. A production build, started with the Supabase request log:
 *        npm run build
 *        NODE_OPTIONS="--require ./tests/perf/fetch-log.cjs" PERF_FETCH_LOG=tests/perf/out/fetch.log npx next start -p 3200
 *   2. BASE_URL=http://localhost:3200 tsx tests/perf/admin-perf.ts measure baseline   (or: after)
 *   3. tsx tests/perf/admin-perf.ts report
 *
 * Signs in as a throw-away admin (created with the secret key in .env.local, deleted at the end, like
 * tests/e2e/admin-cms.ts). Every page is opened once to warm up, then measured in a fresh browser
 * context (empty browser cache): server response time (TTFB), load, time to a usable screen (the page
 * heading visible), requests and bytes, JavaScript bytes, and the Supabase round trips the server made
 * for it (tests/perf/fetch-log.cjs). Then, in one context, moving between modules with the sidebar, and
 * two saves of unchanged values (Home hero, Contact settings), whose rows are snapshotted and restored.
 * Each network profile is measured: no throttling and "Fast 4G" (Chrome's preset: 165 ms latency,
 * about 8.1 Mbps down, 1.35 Mbps up).
 */
import { config } from 'dotenv';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

config({ path: '.env.local' });
const BASE = (process.env.BASE_URL ?? 'http://localhost:3200').replace(/\/$/, '');
const OUT = path.join('tests', 'perf', 'out');
const FETCH_LOG = process.env.PERF_FETCH_LOG ?? path.join(OUT, 'fetch.log');
const RUNS = Number(process.env.RUNS ?? 3);

export const ADMIN_PAGES = [
  { name: 'Dashboard', path: '/admin', list: false },
  { name: 'Home hero', path: '/admin/home', list: false },
  { name: 'Vehicles', path: '/admin/vehicles', list: true },
  { name: 'Packages', path: '/admin/packages', list: true },
  { name: 'Services', path: '/admin/services', list: true },
  { name: 'Gallery', path: '/admin/gallery', list: true },
  { name: 'Destinations', path: '/admin/destinations', list: true },
  { name: 'About', path: '/admin/about', list: false },
  { name: 'Images', path: '/admin/media', list: true },
  { name: 'Enquiries', path: '/admin/enquiries', list: true },
  { name: 'Contact', path: '/admin/contact', list: false },
];

const PROFILES = {
  normal: null,
  fast4g: { offline: false, latency: 165, downloadThroughput: (9 * 1000 * 1000 * 0.9) / 8, uploadThroughput: (1.5 * 1000 * 1000 * 0.9) / 8 },
} as const;
type Profile = keyof typeof PROFILES;

interface PageResult {
  name: string;
  path: string;
  profile: Profile;
  ttfb: number;
  load: number;
  usable: number;
  firstRows: number | null;
  requests: number;
  bytes: number;
  jsBytes: number;
  imageBytes: number;
  db: { count: number; totalMs: number; maxMs: number; serialMs: number; calls: string[] };
}
interface NavResult {
  from: string;
  to: string;
  profile: Profile;
  ms: number;
}
interface SaveResult {
  name: string;
  profile: Profile;
  ms: number;
}
interface Measure {
  label: string;
  base: string;
  date: string;
  runs: number;
  pages: PageResult[];
  navs: NavResult[];
  saves: SaveResult[];
  /** How Supabase signs access tokens (RS256/ES256: checked locally; HS256: needs a call to Supabase Auth). */
  jwtAlg?: string;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};

function readLog(from: number, to: number) {
  if (!existsSync(FETCH_LOG)) return [];
  return readFileSync(FETCH_LOG, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { t: number; ms: number; method: string; path: string; query: string; status: number })
    .filter((l) => l.t >= from && l.t <= to);
}

/** Wall time covered by the calls (overlapping calls counted once): what the page waited for. */
function serialMs(calls: { t: number; ms: number }[]) {
  const iv = calls.map((c) => [c.t, c.t + c.ms]).sort((a, b) => a[0] - b[0]);
  let total = 0;
  let end = -Infinity;
  for (const [s, e] of iv) {
    if (s > end) {
      total += e - s;
      end = e;
    } else if (e > end) {
      total += e - end;
      end = e;
    }
  }
  return total;
}

async function throttle(page: Page, profile: Profile) {
  const cond = PROFILES[profile];
  if (!cond) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', cond);
}

async function login(context: BrowserContext, email: string, password: string) {
  const page = await context.newPage();
  await page.goto(`${BASE}/admin/login`);
  await page.fill('#email', email);
  await page.fill('#password', password);
  await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/admin/login'), { timeout: 30000 }), page.click('button[type=submit]')]);
  await page.close();
}

/** The page heading of an admin screen (every module has one). */
const heading = (page: Page) => page.locator('.adm-head h1, main h1').first();

async function measurePage(context: BrowserContext, p: (typeof ADMIN_PAGES)[number], profile: Profile): Promise<PageResult> {
  const page = await context.newPage();
  await throttle(page, profile);
  await new Promise((r) => setTimeout(r, 300)); // separate this page's log lines from the previous one's
  const t0 = Date.now();
  await page.goto(BASE + p.path, { waitUntil: 'commit' });
  await heading(page).waitFor({ timeout: 60000 });
  const usable = Date.now() - t0;
  let firstRows: number | null = null;
  if (p.list) {
    await page
      .locator('table tbody tr, .adm-media-grid > *, .adm-list > *')
      .first()
      .waitFor({ timeout: 60000 })
      .then(() => (firstRows = Date.now() - t0))
      .catch(() => (firstRows = null));
  }
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  const t1 = Date.now();
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const sum = (f: (r: PerformanceResourceTiming) => boolean) => res.filter(f).reduce((a, r) => a + (r.transferSize || 0), 0);
    return {
      ttfb: Math.round(n.responseStart - n.startTime),
      load: Math.round(n.loadEventEnd - n.startTime),
      requests: res.length + 1,
      bytes: sum(() => true) + (n.transferSize || 0),
      jsBytes: sum((r) => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.name)),
      imageBytes: sum((r) => r.initiatorType === 'img' || /\/_next\/image|\.(png|jpe?g|webp|avif)(\?|$)/i.test(r.name)),
    };
  });
  // Server calls for this navigation only: the document request (iframe previews call /api/admin/preview later).
  const calls = readLog(t0, t1).filter((c) => !c.path.includes('/storage/v1/object/public/'));
  await page.close();
  return {
    name: p.name,
    path: p.path,
    profile,
    ...nav,
    usable,
    firstRows,
    db: {
      count: calls.length,
      totalMs: calls.reduce((a, c) => a + c.ms, 0),
      maxMs: Math.max(0, ...calls.map((c) => c.ms)),
      serialMs: serialMs(calls),
      calls: calls.map((c) => `${c.method} ${c.path}${c.query ? c.query.slice(0, 60) : ''} ${c.ms}ms`),
    },
  };
}

/** Sidebar navigation: from each module to the next, in one tab (client-side navigation). */
async function measureNavs(context: BrowserContext, profile: Profile): Promise<NavResult[]> {
  const page = await context.newPage();
  await throttle(page, profile);
  await page.goto(BASE + ADMIN_PAGES[0].path);
  await heading(page).waitFor();
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  const out: NavResult[] = [];
  for (let i = 1; i < ADMIN_PAGES.length; i++) {
    const from = ADMIN_PAGES[i - 1], to = ADMIN_PAGES[i];
    const link = page.locator(`nav a[href="${to.path}"]`).first();
    if (!(await link.count())) continue;
    const t0 = Date.now();
    await link.click();
    await page.waitForURL((u) => u.pathname === to.path, { timeout: 60000 });
    await heading(page).waitFor();
    // The new screen is usable when its heading is the new one and the loading state is gone.
    await page
      .waitForFunction(
        () => !document.querySelector('.adm-skeleton') && ![...document.querySelectorAll('[role="status"]')].some((e) => /Loading/.test(e.textContent ?? '')),
        null,
        { timeout: 60000 },
      )
      .catch(() => {});
    out.push({ from: from.name, to: to.name, profile, ms: Date.now() - t0 });
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  }
  await page.close();
  return out;
}

async function measureSaves(context: BrowserContext, profile: Profile): Promise<SaveResult[]> {
  const out: SaveResult[] = [];
  const page = await context.newPage();
  await throttle(page, profile);
  // Home hero: saved through PUT /api/admin/hero with the values already stored.
  await page.goto(`${BASE}/admin/home`);
  await page.getByRole('button', { name: 'Save hero' }).waitFor();
  let t0 = Date.now();
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/admin/hero', { timeout: 60000 }),
    page.getByRole('button', { name: 'Save hero' }).click(),
  ]);
  out.push({ name: 'Home hero (PUT /api/admin/hero)', profile, ms: Date.now() - t0 });
  // Contact settings: a server action form, saved unchanged.
  await page.goto(`${BASE}/admin/contact`);
  const save = page.getByRole('button', { name: 'Save contact details' });
  await save.waitFor();
  t0 = Date.now();
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && 'next-action' in r.request().headers(), { timeout: 60000 }), save.click()]);
  await page.getByText(/Saved/).first().waitFor({ timeout: 60000 }).catch(() => {});
  out.push({ name: 'Contact settings (server action)', profile, ms: Date.now() - t0 });
  await page.close();
  return out;
}

/** tsx compiles named functions with a __name helper that page.evaluate code does not have. */
async function newContext(browser: Browser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript('window.__name = (f) => f');
  // The original Gallery list loads every photo at full size: allow it to finish.
  ctx.setDefaultTimeout(180_000);
  ctx.setDefaultNavigationTimeout(180_000);
  return ctx;
}

async function measure(label: string) {
  mkdirSync(OUT, { recursive: true });
  const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!, SECRET = process.env.SUPABASE_SECRET_KEY!;
  if (!SB_URL || !SECRET) throw new Error('Missing Supabase variables in .env.local');
  const svc = createClient(SB_URL, SECRET, { auth: { persistSession: false } });
  const RUN = randomUUID().slice(0, 8);
  const email = `e2e-perf-${RUN}@example.com`;
  const password = `Perf-${randomUUID()}`;

  // Rows the saves write (with unchanged values): restored exactly afterwards.
  const snap = {
    hero: (await svc.from('hero_section').select('*').eq('id', 1).maybeSingle()).data,
    contact: (await svc.from('contact_info').select('*').eq('id', 1).maybeSingle()).data,
    docs: (await svc.from('page_content').select('*').in('key', ['contact', 'site_settings'])).data ?? [],
  };

  let userId = '';
  let browser: Browser | null = null;
  const result: Measure = { label, base: BASE, date: new Date().toISOString(), runs: RUNS, pages: [], navs: [], saves: [] };
  try {
    const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(`create user: ${error.message}`);
    userId = data.user.id;
    const { error: e2 } = await svc.from('admin_users').insert({ user_id: userId, email });
    if (e2) throw new Error(`admin_users: ${e2.message}`);

    browser = await chromium.launch();
    const session = await newContext(browser);
    await login(session, email, password);
    // The signing algorithm, from the header of the session's access token (the cookie value is base64 JSON).
    for (const c of await session.cookies()) {
      if (!/^sb-.*-auth-token/.test(c.name) || result.jwtAlg) continue;
      try {
        const raw = decodeURIComponent(c.value);
        const json = raw.startsWith('base64-') ? Buffer.from(raw.slice(7), 'base64').toString('utf8') : raw;
        const token = JSON.parse(json).access_token as string;
        result.jwtAlg = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8')).alg;
      } catch {
        /* chunked cookie: ignored */
      }
    }
    const cookies = await session.cookies();

    // Warm-up: every page once (server caches, compiled routes).
    const warm = await session.newPage();
    for (const p of ADMIN_PAGES) await warm.goto(BASE + p.path, { waitUntil: 'load' });
    await warm.close();

    for (const profile of Object.keys(PROFILES) as Profile[]) {
      for (const p of ADMIN_PAGES) {
        const runs: PageResult[] = [];
        for (let i = 0; i < RUNS; i++) {
          // A fresh context = empty browser cache, signed in with the same cookies.
          const ctx = await newContext(browser);
          await ctx.addCookies(cookies);
          runs.push(await measurePage(ctx, p, profile));
          await ctx.close();
        }
        // Median of the runs, field by field; the database calls of the median-TTFB run.
        const byTtfb = [...runs].sort((a, b) => a.ttfb - b.ttfb)[Math.floor((runs.length - 1) / 2)];
        const m = (k: 'ttfb' | 'load' | 'usable' | 'requests' | 'bytes' | 'jsBytes' | 'imageBytes') => median(runs.map((r) => r[k]));
        const rows = runs.map((r) => r.firstRows).filter((x): x is number => x !== null);
        result.pages.push({ ...byTtfb, ttfb: m('ttfb'), load: m('load'), usable: m('usable'), requests: m('requests'), bytes: m('bytes'), jsBytes: m('jsBytes'), imageBytes: m('imageBytes'), firstRows: rows.length ? median(rows) : null });
        console.log(`${profile} ${p.name}: TTFB ${m('ttfb')} ms, usable ${m('usable')} ms, ${byTtfb.db.count} Supabase calls`);
      }
      result.navs.push(...(await measureNavs(session, profile)));
      result.saves.push(...(await measureSaves(session, profile)));
    }
    await session.close();
  } finally {
    await browser?.close();
    // Restore the saved rows exactly, then remove the throw-away admin and its traces.
    if (snap.hero) await svc.from('hero_section').upsert(snap.hero);
    if (snap.contact) await svc.from('contact_info').upsert(snap.contact);
    for (const d of snap.docs) await svc.from('page_content').upsert(d);
    if (userId) {
      await svc.from('admin_users').delete().eq('user_id', userId);
      await svc.auth.admin.deleteUser(userId);
    }
    await svc.from('login_attempts').delete().eq('email', email);
  }
  writeFileSync(path.join(OUT, `${label}.json`), JSON.stringify(result, null, 1));
  console.log(`wrote ${path.join(OUT, `${label}.json`)}`);
}

/* ------------------------------------------------------------------ report */

const kb = (b: number) => `${(b / 1024).toFixed(0)} KB`;

function table(m: Measure, profile: Profile, before?: Measure) {
  const head = before
    ? '| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |'
    : '| Page | TTFB (ms) | Usable (ms) | Load (ms) | First rows (ms) | Requests | Transfer | JS | Images | Supabase calls | Supabase wait (ms) | Slowest call (ms) |';
  const lines = [head, '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const p of m.pages.filter((x) => x.profile === profile)) {
    const b = before?.pages.find((x) => x.profile === profile && x.path === p.path);
    const c = (now: number | null, was: number | null | undefined, f: (n: number) => string = String) =>
      now === null ? '–' : b && was !== undefined && was !== null ? `${f(was)} → **${f(now)}**` : f(now);
    lines.push(
      `| ${p.name} | ${c(p.ttfb, b?.ttfb)} | ${c(p.usable, b?.usable)} | ${c(p.load, b?.load)} | ${c(p.firstRows, b?.firstRows)} | ${c(p.requests, b?.requests)} | ${c(p.bytes, b?.bytes, kb)} | ${c(p.jsBytes, b?.jsBytes, kb)} | ${c(p.imageBytes, b?.imageBytes, kb)} | ${c(p.db.count, b?.db.count)} | ${c(p.db.serialMs, b?.db.serialMs)} | ${c(p.db.maxMs, b?.db.maxMs)} |`,
    );
  }
  return lines.join('\n');
}

function navTable(m: Measure, before?: Measure) {
  const lines = ['| From → to | Normal (ms) | Fast 4G (ms) |', '|---|---|---|'];
  for (const n of m.navs.filter((x) => x.profile === 'normal')) {
    const f = m.navs.find((x) => x.profile === 'fast4g' && x.to === n.to);
    const b = (p: Profile) => before?.navs.find((x) => x.profile === p && x.to === n.to)?.ms;
    const c = (now: number | undefined, was: number | undefined) => (now === undefined ? '–' : was !== undefined ? `${was} → **${now}**` : String(now));
    lines.push(`| ${n.from} → ${n.to} | ${c(n.ms, b('normal'))} | ${c(f?.ms, b('fast4g'))} |`);
  }
  return lines.join('\n');
}

function saveTable(m: Measure, before?: Measure) {
  const lines = ['| Save | Normal (ms) | Fast 4G (ms) |', '|---|---|---|'];
  for (const s of m.saves.filter((x) => x.profile === 'normal')) {
    const f = m.saves.find((x) => x.profile === 'fast4g' && x.name === s.name);
    const b = (p: Profile) => before?.saves.find((x) => x.profile === p && x.name === s.name)?.ms;
    const c = (now: number | undefined, was: number | undefined) => (now === undefined ? '–' : was !== undefined ? `${was} → **${now}**` : String(now));
    lines.push(`| ${s.name} | ${c(s.ms, b('normal'))} | ${c(f?.ms, b('fast4g'))} |`);
  }
  return lines.join('\n');
}

function callList(m: Measure) {
  return m.pages
    .filter((p) => p.profile === 'normal')
    .map((p) => `**${p.name}** (${p.db.count} calls):\n\n${p.db.calls.map((c) => `- \`${c}\``).join('\n') || '- none'}`)
    .join('\n\n');
}

function report() {
  const read = (l: string) => (existsSync(path.join(OUT, `${l}.json`)) ? (JSON.parse(readFileSync(path.join(OUT, `${l}.json`), 'utf8')) as Measure) : null);
  const base = read('baseline');
  const after = read('after');
  const intro = (m: Measure) =>
    `Measured ${m.date.slice(0, 10)} on ${m.base} (a local production build: \`next build\` + \`next start\`, signed in, warm), by \`tests/perf/admin-perf.ts\`. Each page: median of ${m.runs} loads in a fresh browser context (empty cache). "Usable" = from the navigation start until the page heading is on screen; "First rows" = until the first list row (or image tile) is on screen. Supabase calls are the server's requests to Supabase (database, auth, storage) for that page, logged by \`tests/perf/fetch-log.cjs\`; "wait" counts overlapping calls once.\n\nThe middleware runs in Next.js' edge sandbox, whose requests the log cannot see: its Supabase calls are listed per page in the text, from the code. Access tokens are signed with ${m.jwtAlg ?? 'an unknown algorithm'}${m.jwtAlg && !m.jwtAlg.startsWith('HS') ? ' (asymmetric: a signature can be checked without asking Supabase Auth)' : ''}.\n\nFast 4G = Chrome's preset (165 ms latency, about 8.1 Mbps down, 1.35 Mbps up).\n`;
  if (base) {
    writeFileSync(
      path.join('docs', 'ADMIN_PERF_BASELINE.md'),
      `# Admin performance: baseline\n\n${intro(base)}\n## Page loads, no throttling\n\n${table(base, 'normal')}\n\n## Page loads, Fast 4G\n\n${table(base, 'fast4g')}\n\n## Moving between modules (sidebar)\n\n${navTable(base)}\n\n## Saves\n\n${saveTable(base)}\n\n## Supabase calls per page (no throttling)\n\n${callList(base)}\n`,
    );
    console.log('wrote docs/ADMIN_PERF_BASELINE.md');
  }
  if (base && after) {
    writeFileSync(
      path.join('docs', 'ADMIN_PERF_AFTER.md'),
      `# Admin performance: before → after\n\n${intro(after)}\nEach cell: before → **after**.\n\n## Page loads, no throttling\n\n${table(after, 'normal', base)}\n\n## Page loads, Fast 4G\n\n${table(after, 'fast4g', base)}\n\n## Moving between modules (sidebar)\n\n${navTable(after, base)}\n\n## Saves\n\n${saveTable(after, base)}\n\n## Supabase calls per page after (no throttling)\n\n${callList(after)}\n`,
    );
    console.log('wrote docs/ADMIN_PERF_AFTER.md');
  }
}

const [cmd, label] = process.argv.slice(2);
if (cmd === 'measure') measure(label ?? 'baseline').catch((e) => { console.error(e); process.exit(1); });
else if (cmd === 'report') report();
else { console.error('usage: admin-perf.ts measure <baseline|after> | report'); process.exit(1); }
