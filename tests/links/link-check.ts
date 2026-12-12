/**
 * Internal link checker for the public site.
 *
 * Usage: BASE_URL=https://kumaranelitetravels.vercel.app tsx tests/links/link-check.ts [label]
 *
 * Starts at the public pages and follows every internal link (same origin; /admin and /api are
 * skipped), so new pages such as /packages/<slug> are found too. Each page is opened in Chromium at
 * 1440 px and at 375 px, and every <a href> in the rendered page is collected (the mobile menu,
 * footer and links added by scripts included). Then:
 *   - every internal URL is requested (redirects followed) and its final status recorded;
 *   - every #anchor is looked up in the target page's HTML (an element with that id or name).
 * Prints a Markdown report and writes it, with the raw results, to tests/links/out/<label>.{md,json}.
 * Exits 1 when an internal link is broken (status 4xx/5xx or a missing anchor).
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const BASE = (process.env.BASE_URL ?? 'http://localhost:3100').replace(/\/$/, '');
const LABEL = process.argv[2] ?? 'report';
const START = ['/', '/about', '/services', '/packages', '/destinations', '/gallery', '/vehicles', '/contact', '/booking'];
const WIDTHS = [1440, 375];
const SKIP = /^\/(admin|api|_next|dist|assets|css|js|fonts)(\/|$)/;

interface Found {
  page: string;
  width: number;
  href: string;
  text: string;
}

const origin = new URL(BASE).origin;
const internal = (u: URL) => u.origin === origin;
const pathOf = (u: URL) => u.pathname + u.search;

async function main() {
  const browser = await chromium.launch();
  const found: Found[] = [];
  const queue = [...START];
  const seen = new Set<string>(queue);
  const pageStatus = new Map<string, number>();

  while (queue.length) {
    const p = queue.shift()!;
    for (const width of WIDTHS) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      const res = await page.goto(BASE + p, { waitUntil: 'load' }).catch(() => null);
      pageStatus.set(p, res?.status() ?? 0);
      if (res && res.status() < 400) {
        const links = await page.$$eval('a[href]', (as) =>
          as.map((a) => ({ href: a.getAttribute('href') ?? '', text: (a.textContent || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60) })),
        );
        for (const l of links) {
          found.push({ page: p, width, ...l });
          let u: URL;
          try {
            u = new URL(l.href, BASE + p);
          } catch {
            continue;
          }
          if (!internal(u) || SKIP.test(u.pathname)) continue;
          const key = pathOf(u);
          if (!seen.has(key)) {
            seen.add(key);
            queue.push(key);
          }
        }
      }
      await context.close();
    }
  }
  await browser.close();

  // Status of every internal URL, and the ids/names of each page (for #anchors).
  const html = new Map<string, string>();
  const status = new Map<string, number>();
  async function load(key: string) {
    if (status.has(key)) return;
    const r = await fetch(BASE + key, { redirect: 'follow' }).catch(() => null);
    status.set(key, r?.status ?? 0);
    html.set(key, r && r.ok ? await r.text() : '');
  }

  interface Result extends Found {
    target: string;
    status: number | string;
    anchor: string;
    ok: boolean;
  }
  const results: Result[] = [];
  const unique = new Map<string, Found>();
  for (const f of found) unique.set(`${f.page}|${f.width}|${f.href}|${f.text}`, f);

  for (const f of unique.values()) {
    const h = f.href.trim();
    if (/^(tel:|mailto:|javascript:)/i.test(h)) continue;
    if (h === '#') {
      results.push({ ...f, target: '#', status: '-', anchor: 'placeholder (#)', ok: true });
      continue;
    }
    let u: URL;
    try {
      u = new URL(h, BASE + f.page);
    } catch {
      results.push({ ...f, target: h, status: 'bad URL', anchor: '', ok: false });
      continue;
    }
    if (!internal(u)) continue;
    const key = pathOf(u);
    await load(key);
    const st = status.get(key)!;
    let anchor = '';
    let ok = st > 0 && st < 400;
    if (u.hash && u.hash.length > 1) {
      const id = decodeURIComponent(u.hash.slice(1));
      const doc = html.get(key) ?? '';
      const has = new RegExp(`\\s(id|name)="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(doc);
      anchor = has ? `#${id} found` : `#${id} MISSING`;
      if (!has) ok = false;
    }
    results.push({ ...f, target: key + (u.hash || ''), status: st, anchor, ok });
  }

  // Report: broken links first (grouped by target), then a per-page summary.
  const broken = results.filter((r) => !r.ok);
  const byTarget = new Map<string, Result[]>();
  for (const r of broken) byTarget.set(`${r.target}|${r.status}|${r.anchor}`, [...(byTarget.get(`${r.target}|${r.status}|${r.anchor}`) ?? []), r]);

  const lines: string[] = [];
  lines.push(`Base URL: ${BASE}  `, `Checked: ${new Date().toISOString()}  `, `Widths: ${WIDTHS.join(' px, ')} px  `);
  lines.push(`Pages crawled: ${pageStatus.size}  `, `Links found: ${results.length} internal (${new Set(results.map((r) => r.target)).size} distinct targets)  `);
  lines.push(`Broken: ${broken.length} link instances, ${byTarget.size} distinct targets`, '');
  lines.push('### Pages crawled', '', '| Page | Status |', '|---|---|');
  for (const [p, s] of pageStatus) lines.push(`| \`${p}\` | ${s} |`);
  lines.push('', '### Broken internal links', '');
  if (!byTarget.size) lines.push('None.');
  else {
    lines.push('| Target | Result | Found on (page @ width: link text) |', '|---|---|---|');
    for (const [k, rs] of byTarget) {
      const [target, st, anchor] = k.split('|');
      const where = [...new Set(rs.map((r) => `${r.page} @${r.width}: "${r.text}"`))].join('<br>');
      lines.push(`| \`${target}\` | ${anchor || `HTTP ${st}`}${anchor && st !== '200' ? ` (HTTP ${st})` : ''} | ${where} |`);
    }
  }
  const placeholders = results.filter((r) => r.target === '#');
  if (placeholders.length) {
    lines.push('', '### Placeholder links (`href="#"`, not broken)', '');
    for (const t of new Set(placeholders.map((r) => `${r.page}: "${r.text}"`))) lines.push(`- ${t}`);
  }
  const md = lines.join('\n');
  console.log(md);
  const out = path.join('tests', 'links', 'out');
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, `${LABEL}.md`), md);
  writeFileSync(path.join(out, `${LABEL}.json`), JSON.stringify({ base: BASE, pageStatus: [...pageStatus], results }, null, 1));
  process.exitCode = broken.length ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
