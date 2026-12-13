import { chromium } from 'playwright';
/** One admin page, signed in on the mock: npx tsx tests/visual/admin-shot.ts <path> <out.png> [width] */
const BASE = (process.env.BASE_URL ?? 'http://localhost:3102').replace(/\/$/, '');
const [, , path, out, width = '1440'] = process.argv;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: Number(width), height: 900 } });
  await ctx.addInitScript('globalThis.__name = (f) => f;');
  const p = await ctx.newPage();
  const errs: string[] = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, Number(process.env.ERR_LEN ?? 300))));
  await p.goto(`${BASE}/admin/login`);
  await p.fill('#email', 'admin@mock.test');
  await p.fill('#password', 'mock-password-123');
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith('/admin/login'), { timeout: 60000 }), p.click('button[type=submit]')]);
  await p.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
  await p.screenshot({ path: out, fullPage: true, caret: 'initial' });
  console.log('errors:', errs);
  await b.close();
})();
