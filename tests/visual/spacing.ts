/**
 * Section-spacing audit: measures the empty space between consecutive sections of every public page.
 *
 * Usage (a running site at BASE_URL, default http://localhost:3100, e.g. `CONTENT_SOURCE=seed next dev -p 3100`):
 *   tsx tests/visual/spacing.ts measure before   # measurements + full-page screenshots -> tests/visual/spacing/before
 *   tsx tests/visual/spacing.ts measure after
 *   tsx tests/visual/spacing.ts report           # docs/SPACING_BASELINE.md (+ docs/SPACING_AFTER.md when "after" exists)
 *
 * A page is read as a list of blocks: the header, each child of <main> (curve dividers are part of the boundary,
 * not blocks) and the footer. For each pair of consecutive blocks it records:
 *   gap   the visible empty space: from the lowest visible content of the first block to the highest of the next
 *   above the part of that gap inside the first block (its bottom space)
 *   below the part inside the next block (its top space)
 * "Visible content" is text, images, icons, form fields, buttons and anything with its own background, border or
 * shadow (cards, pills), clipped by any overflow-hiding ancestor and by the viewport's sides (carousel slides that
 * are scrolled away do not count).
 *
 * The report also checks: horizontal scrolling, overlapping blocks, content closer than 16px across a boundary,
 * anchor links landing below the sticky header, and that every block's content is pixel-identical before and after
 * (a crop of each block's content area from the two screenshots).
 */
import { chromium, type Page } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const BASE = process.env.BASE_URL ?? "http://localhost:3100";
const OUT = path.join("tests", "visual", "spacing");

export const SPACING_PAGES = [
  { name: "home", path: "/" },
  { name: "about", path: "/about" },
  { name: "services", path: "/services" },
  { name: "packages", path: "/packages" },
  { name: "package-detail", path: "/packages/ooty-getaway" },
  { name: "destinations", path: "/destinations" },
  { name: "vehicles", path: "/vehicles" },
  { name: "gallery", path: "/gallery" },
  { name: "contact", path: "/contact" },
];
/** WIDTHS=375,1440 limits a run (a quick probe). */
const WIDTHS = process.env.WIDTHS
  ? process.env.WIDTHS.split(",").map(Number)
  : [360, 375, 414, 768, 1024, 1280, 1440, 1920];
/** Widths with a saved full-page screenshot (the before/after visual comparison). */
const SHOT_WIDTHS = [375, 414, 768, 1024, 1440, 1920];

type Band = "mobile" | "tablet" | "desktop" | "large";
const band = (w: number): Band =>
  w < 640 ? "mobile" : w < 1024 ? "tablet" : w < 1536 ? "desktop" : "large";
/** Target visible gap between two sections on the same background. */
const SAME_BG: Record<Band, [number, number]> = {
  mobile: [40, 48],
  tablet: [56, 64],
  desktop: [72, 80],
  large: [88, 96],
};
/**
 * Two blocks on different backgrounds: each block keeps its own inner padding (rule 4: about 40 / 56 / 72), so each
 * side of the boundary is checked on its own: at least 16px (nothing touches the edge of a colour) and at most that
 * padding plus 10px (the leading above the first line of text, about 9px for the small uppercase labels).
 */
const PER_SIDE: Record<Band, [number, number]> = {
  mobile: [16, 50],
  tablet: [16, 66],
  desktop: [16, 82],
  large: [16, 82],
};

interface Block {
  label: string;
  top: number;
  bottom: number;
  contentTop: number | null;
  contentBottom: number | null;
  bg: string;
  hero: boolean;
}
interface Pair {
  from: string;
  to: string;
  sameBg: boolean;
  gap: number | null;
  above: number | null;
  below: number | null;
  boxGap: number;
  /** A sticky/fixed header overlaps the next block (the page's first block slides under it): not a spacing pair. */
  edge: "header" | "footer" | null;
}
interface Measure {
  page: string;
  width: number;
  height: number;
  hScroll: boolean;
  blocks: Block[];
  pairs: Pair[];
  anchors: { id: string; top: number; headerBottom: number }[];
  errors: string[];
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const height = await page.evaluate(
    () => document.documentElement.scrollHeight,
  );
  for (let y = 0; y <= height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.clock.runFor(200);
  }
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.clock.runFor(1500);
  await page
    .waitForFunction(
      () => Array.from(document.images).every((img) => img.complete),
      null,
      { timeout: 30000 },
    )
    .catch(() => console.warn("  some images still loading"));
  // Loaded is not painted: wait until every image is decoded too (a lazy photo was still black in a screenshot).
  // Only images that have loaded (decode() never settles for one that has not), and a real 5 s limit on the Node
  // side, as the page's clock is faked.
  await Promise.race([
    page.evaluate(() =>
      Promise.all(
        Array.from(document.images)
          .filter((img) => img.complete && img.naturalWidth > 0)
          .map((img) => img.decode().catch(() => {})),
      ),
    ),
    new Promise((resolve) => setTimeout(resolve, 5000)),
  ]);
  await page.clock.runFor(300);
}

/** Runs in the page: blocks with their content extents. */
function readBlocks(): { blocks: Block[]; hScroll: boolean; height: number } {
  const vw = document.documentElement.clientWidth;
  const sy = window.scrollY;
  const REPLACED = new Set([
    "IMG",
    "SVG",
    "VIDEO",
    "IFRAME",
    "CANVAS",
    "INPUT",
    "TEXTAREA",
    "SELECT",
    "BUTTON",
    "PICTURE",
    "I",
  ]);
  const transparent = (c: string) =>
    c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  const effectiveBg = (el: Element | null): string => {
    for (let e = el; e; e = e.parentElement) {
      const c = getComputedStyle(e).backgroundColor;
      if (!transparent(c)) return c;
    }
    return "rgb(255, 255, 255)";
  };
  const describe = (e: Element) => {
    const cls =
      typeof e.className === "string"
        ? e.className.trim().split(/\s+/).filter(Boolean)[0]
        : "";
    return e.tagName.toLowerCase() + (e.id ? "#" + e.id : cls ? "." + cls : "");
  };
  /**
   * The vertical/horizontal window an element is visible through (overflow-clipping ancestors). For text, its own
   * element clips it too (line-clamped text, text pushed out of an overflow-hidden tile).
   */
  const clipOf = (el: Element, stop: Element, self: boolean) => {
    let top = -Infinity,
      bottom = Infinity,
      left = 0,
      right = vw;
    for (
      let e = self ? el : el.parentElement;
      e && e !== stop.parentElement;
      e = e.parentElement
    ) {
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      if (cs.overflowX !== "visible") {
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
      }
      if (cs.overflowY !== "visible") {
        top = Math.max(top, r.top);
        bottom = Math.min(bottom, r.bottom);
      }
    }
    return { top, bottom, left, right };
  };
  const extent = (root: Element) => {
    const rootBg = effectiveBg(root);
    let top = Infinity,
      bottom = -Infinity;
    const add = (
      r: { top: number; bottom: number; left: number; right: number },
      el: Element,
      text = false,
    ) => {
      if (r.bottom - r.top <= 1 || r.right - r.left <= 1) return; // also skips 1px screen-reader-only text
      const c = clipOf(el, root, text);
      const t = Math.max(r.top, c.top),
        b = Math.min(r.bottom, c.bottom);
      const l = Math.max(r.left, c.left),
        rr = Math.min(r.right, c.right);
      if (b - t < 1 || rr - l < 1) return;
      top = Math.min(top, t);
      bottom = Math.max(bottom, b);
    };
    const walk = (el: Element) => {
      if (
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      )
        return;
      const cs = getComputedStyle(el);
      if (
        cs.clip === "rect(0px, 0px, 0px, 0px)" ||
        cs.clipPath.startsWith("inset(50%")
      )
        return; // visually hidden
      const r = el.getBoundingClientRect();
      const tag = el.tagName.toUpperCase();
      const ownBg =
        !transparent(cs.backgroundColor) && cs.backgroundColor !== rootBg;
      const ownBox =
        ownBg ||
        cs.backgroundImage !== "none" ||
        cs.boxShadow !== "none" ||
        ["Top", "Bottom", "Left", "Right"].some(
          (s) =>
            parseFloat(cs.getPropertyValue(`border-${s.toLowerCase()}-width`)) >
              0 &&
            !transparent(
              cs.getPropertyValue(`border-${s.toLowerCase()}-color`),
            ),
        );
      if (el !== root && (REPLACED.has(tag) || ownBox)) add(r, el);
      if (tag === "SVG" || tag === "IFRAME") return;
      for (const n of Array.from(el.childNodes)) {
        if (
          n.nodeType === Node.TEXT_NODE &&
          n.textContent &&
          n.textContent.trim()
        ) {
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const tr of Array.from(range.getClientRects()))
            add(tr, el, true);
        } else if (n.nodeType === Node.ELEMENT_NODE) walk(n as Element);
      }
    };
    walk(root);
    return top === Infinity
      ? { top: null, bottom: null }
      : { top: top + sy, bottom: bottom + sy };
  };
  const header = document.querySelector("#homeNav") as HTMLElement;
  const main = document.querySelector("main")!;
  const footer = document.querySelector("footer")!;
  const els: Element[] = [
    header,
    ...Array.from(main.children)
      .filter((c) => !c.classList.contains("curve-divider"))
      // A wrapper around a single section (About: div.about-cta > section.cta-band) is measured as that section.
      .map((c) =>
        c.tagName === "DIV" &&
        c.children.length === 1 &&
        c.firstElementChild!.tagName === "SECTION"
          ? c.firstElementChild!
          : c,
      ),
    footer,
  ];
  const blocks = els.map((el, i) => {
    const r = el.getBoundingClientRect();
    const e = extent(el);
    return {
      label: el === header ? "header" : el === footer ? "footer" : describe(el),
      top: Math.round(r.top + sy),
      bottom: Math.round(r.bottom + sy),
      contentTop: e.top === null ? null : Math.round(e.top),
      contentBottom: e.bottom === null ? null : Math.round(e.bottom),
      bg: effectiveBg(el),
      hero: i === 1 && /hero|banner/.test(el.className.toString()),
    };
  });
  return {
    blocks,
    hScroll:
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
    height: document.documentElement.scrollHeight,
  };
}

function toPairs(blocks: Block[]): Pair[] {
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < blocks.length; i++) {
    const a = blocks[i],
      b = blocks[i + 1];
    const gap =
      a.contentBottom !== null && b.contentTop !== null
        ? b.contentTop - a.contentBottom
        : null;
    pairs.push({
      from: a.label,
      to: b.label,
      sameBg: a.bg === b.bg,
      gap,
      above: a.contentBottom === null ? null : a.bottom - a.contentBottom,
      below: b.contentTop === null ? null : b.contentTop - b.top,
      boxGap: b.top - a.bottom,
      edge:
        a.label === "header"
          ? "header"
          : b.label === "footer"
            ? "footer"
            : null,
    });
  }
  return pairs;
}

async function measure(label: string) {
  const dir = path.join(OUT, label);
  mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch({
    args: [
      "--disable-font-subpixel-positioning",
      "--disable-lcd-text",
      "--font-render-hinting=none",
      "--force-color-profile=srgb",
      "--disable-gpu",
    ],
  });
  const results: Measure[] = [];
  for (const width of WIDTHS) {
    const context = await browser.newContext({
      viewport: {
        width,
        height: width < 640 ? 844 : width < 1024 ? 1024 : 900,
      },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
    });
    // tsx keeps function names with a __name() helper that the page does not have.
    await context.addInitScript("window.__name = (f) => f");
    for (const p of SPACING_PAGES) {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(String(e)));
      await page.clock.install({ time: new Date("2026-12-01T10:00:00+05:30") });
      await page.goto(BASE + p.path, { waitUntil: "load" });
      await settle(page);
      const { blocks, hScroll, height } = await page.evaluate(readBlocks);
      // The screenshot comes first, while the page is still in its first-load state (the header changes once the
      // page has been scrolled). Hidden for it: the floating buttons, which are fixed to the viewport and so land
      // somewhere else on a page of another height (their CSS is not touched). Masked: the map, the polaroid stage
      // and the Home gallery's timed background slideshow.
      if (SHOT_WIDTHS.includes(width)) {
        const hide = await page.addStyleTag({
          content:
            ".whatsapp-floating-tab, .whatsapp-fab, .back-to-top-btn { visibility: hidden !important; }",
        });
        await page.screenshot({
          path: path.join(dir, `${p.name}-${width}.png`),
          fullPage: true,
          animations: "disabled",
          mask: [
            page.locator("iframe"),
            page.locator("#polaroidStage"),
            page.locator(".gallery-bg"),
          ],
        });
        await hide.evaluate((el) => (el as Element).remove());
      }
      // Anchor targets: every id'd block of <main>; after jumping to it, its top must sit below the sticky header.
      // The jump is instant (the site scrolls smoothly, which would be read mid-way); scroll-margin-top still applies.
      await page.evaluate(
        () => (document.documentElement.style.scrollBehavior = "auto"),
      );
      const ids = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main > [id]")).map((e) => e.id),
      );
      const anchors: Measure["anchors"] = [];
      for (const id of ids) {
        await page.evaluate((i) => {
          location.hash = "";
          location.hash = i;
        }, id);
        await page.clock.runFor(300);
        anchors.push(
          await page.evaluate((i) => {
            const nav = document
              .querySelector("#homeNav")!
              .getBoundingClientRect();
            return {
              id: i,
              top: Math.round(
                document.getElementById(i)!.getBoundingClientRect().top,
              ),
              headerBottom: Math.round(nav.bottom),
            };
          }, id),
        );
      }
      results.push({
        page: p.name,
        width,
        height,
        hScroll,
        blocks,
        pairs: toPairs(blocks),
        anchors,
        errors,
      });
      console.log(
        `${p.name} @${width}: ${blocks.length} blocks${hScroll ? " H-SCROLL" : ""}${errors.length ? " errors: " + errors.join(" | ") : ""}`,
      );
      await page.close();
    }
    await context.close();
  }
  await browser.close();
  writeFileSync(
    path.join(OUT, `${label}.json`),
    JSON.stringify(results, null, 1),
  );
}

/* ------------------------------------------------------------------ report */

const fmt = (n: number | null) => (n === null ? "–" : String(n));

/** Is this pair within its target? null when it is not a section-to-section pair (header edge). */
function verdict(p: Pair, width: number): { ok: boolean; why: string } | null {
  if (p.edge === "header") return null;
  // Two full-bleed blocks joined by design (About: the banner sits directly on the story photo): no gap to judge.
  if (p.gap === 0 && p.above === 0 && p.below === 0) return null;
  const b = band(width);
  if (p.gap === null || p.above === null || p.below === null)
    return { ok: false, why: "no content" };
  if (p.gap < 16) return { ok: false, why: "content too close" };
  if (p.sameBg) {
    const [lo, hi] = SAME_BG[b];
    return { ok: p.gap >= lo - 2 && p.gap <= hi + 2, why: `gap ${lo}-${hi}` };
  }
  const [lo, hi] = PER_SIDE[b];
  // The footer's inner layout is out of scope: only the section side of that boundary is checked.
  const sides = p.edge === "footer" ? [p.above] : [p.above, p.below];
  return {
    ok: sides.every((s) => s >= lo - 2 && s <= hi + 2),
    why: `each side ${lo}-${hi}`,
  };
}

function cell(p: Pair, width: number) {
  const v = verdict(p, width);
  const mark = v === null ? "" : v.ok ? " ✓" : " ✗";
  return `${fmt(p.gap)} (${fmt(p.above)}+${fmt(p.below)})${mark}`;
}

function pairKey(p: Pair) {
  return `${p.from} → ${p.to}`;
}

function pageTable(results: Measure[], page: string, before?: Measure[]) {
  const rows = results.filter((r) => r.page === page);
  const keys = rows[0].pairs.map(pairKey);
  const lines = [
    `| Pair | Bg | ${rows.map((r) => r.width).join(" | ")} |`,
    `|---|---|${rows.map(() => "---").join("|")}|`,
  ];
  keys.forEach((k, i) => {
    const sameBg = rows[0].pairs[i].sameBg;
    const cells = rows.map((r) => {
      const p = r.pairs[i];
      if (!before) return cell(p, r.width);
      const b = before
        .find((x) => x.page === page && x.width === r.width)
        ?.pairs.find((x) => pairKey(x) === k);
      return `${fmt(b?.gap ?? null)} → ${cell(p, r.width)}`;
    });
    lines.push(
      `| ${k} | ${sameBg ? "same" : "change"} | ${cells.join(" | ")} |`,
    );
  });
  return lines.join("\n");
}

const LEGEND = `Each cell: **visible gap** (space inside the first block + space inside the next block), in CSS px. The gap runs
from the lowest visible content (text, image, icon, button, card edge) of one block to the highest of the next; curve
dividers between blocks are counted in the gap. ✓ / ✗ = within / outside the target for that width:

| Band | Same background: visible gap | Different background: space on each side |
|---|---|---|
| Mobile (< 640px) | 40–48 | 16–50 (block padding about 40) |
| Tablet (640–1023px) | 56–64 | 16–66 (about 56) |
| Desktop (1024–1535px) | 72–80 | 16–82 (about 72) |
| Large (≥ 1536px) | 88–96 | 16–82 (about 72) |

A 2px tolerance is allowed. Gaps are measured to the text's line box, so a section that starts with a small uppercase
label (EXPLORE, OUR FLEET…) shows about 9px more than its padding; that is why a different-background side may be up
to its padding + 10px. Rows without a mark are informational: "header → …" (the hero starts under the sticky header
and keeps its own height) and two full-bleed blocks joined by design (0 + 0). For "… → footer", only the section's
side is checked: the footer's inner layout is out of scope.`;

function blockCrop(png: PNG, top: number, bottom: number) {
  const h = Math.max(0, Math.min(bottom, png.height) - top);
  const out = new PNG({ width: png.width, height: h });
  PNG.bitblt(png, out, 0, top, png.width, h, 0, 0);
  return out;
}

/** Compares each block's content area (content top to content bottom) between the two screenshots. */
function compareBlocks(before: Measure[], after: Measure[]) {
  const lines: string[] = [];
  let total = 0,
    failed = 0;
  for (const a of after) {
    if (!SHOT_WIDTHS.includes(a.width)) continue;
    const b = before.find((x) => x.page === a.page && x.width === a.width)!;
    const fa = path.join(OUT, "after", `${a.page}-${a.width}.png`),
      fb = path.join(OUT, "before", `${a.page}-${a.width}.png`);
    if (!existsSync(fa) || !existsSync(fb)) continue;
    const pa = PNG.sync.read(readFileSync(fa)),
      pb = PNG.sync.read(readFileSync(fb));
    a.blocks.forEach((blk, i) => {
      const old = b.blocks[i];
      if (!old || old.label !== blk.label) {
        lines.push(
          `| ${a.page} | ${a.width} | ${blk.label} | block order changed |`,
        );
        failed++;
        return;
      }
      // The header is fixed/sticky: compare its own box. Others: the content area.
      const [t0, b0] =
        blk.label === "header"
          ? [old.top, old.bottom]
          : [old.contentTop ?? old.top, old.contentBottom ?? old.bottom];
      const [t1, b1] =
        blk.label === "header"
          ? [blk.top, blk.bottom]
          : [blk.contentTop ?? blk.top, blk.contentBottom ?? blk.bottom];
      total++;
      if (b0 - t0 !== b1 - t1) {
        lines.push(
          `| ${a.page} | ${a.width} | ${blk.label} | content height ${b0 - t0} → ${b1 - t1} |`,
        );
        failed++;
        return;
      }
      const ca = blockCrop(pb, t0, b0),
        cb = blockCrop(pa, t1, b1);
      if (ca.height !== cb.height) {
        lines.push(
          `| ${a.page} | ${a.width} | ${blk.label} | screenshot too short |`,
        );
        failed++;
        return;
      }
      const diff = pixelmatch(ca.data, cb.data, null, ca.width, ca.height, {
        threshold: 0.1,
      });
      if (diff > 0) {
        writeFileSync(
          path.join(OUT, `diff-${a.page}-${a.width}-${i}.png`),
          PNG.sync.write(cb),
        );
        lines.push(
          `| ${a.page} | ${a.width} | ${blk.label} | ${diff} px differ |`,
        );
        failed++;
      }
    });
  }
  return { total, failed, lines };
}

function checks(results: Measure[]) {
  const issues: string[] = [];
  for (const r of results) {
    if (r.hScroll) issues.push(`${r.page} @${r.width}: horizontal scrollbar`);
    for (const p of r.pairs) {
      if (p.edge === "header") continue;
      if (p.boxGap < -1)
        issues.push(
          `${r.page} @${r.width}: ${pairKey(p)} overlap ${p.boxGap}px`,
        );
      // Two full-bleed blocks joined by design (0 + 0, About's banner on its story photo) are not "too close".
      const joined = p.gap === 0 && p.above === 0 && p.below === 0;
      if (p.gap !== null && p.gap < 16 && !joined)
        issues.push(
          `${r.page} @${r.width}: ${pairKey(p)} content only ${p.gap}px apart`,
        );
    }
    for (const a of r.anchors)
      if (a.top < a.headerBottom - 1)
        issues.push(
          `${r.page} @${r.width}: #${a.id} lands under the header (${a.top} < ${a.headerBottom})`,
        );
    for (const e of r.errors)
      issues.push(`${r.page} @${r.width}: console error: ${e}`);
  }
  return issues;
}

function report() {
  const before: Measure[] = JSON.parse(
    readFileSync(path.join(OUT, "before.json"), "utf8"),
  );
  const head = (title: string) =>
    `# ${title}\n\nGenerated by \`tsx tests/visual/spacing.ts\` against the seed content (\`CONTENT_SOURCE=seed\`).\n\n${LEGEND}\n`;
  const count = (rs: Measure[]) => {
    let ok = 0,
      all = 0;
    for (const r of rs)
      for (const p of r.pairs) {
        const v = verdict(p, r.width);
        if (v) {
          all++;
          if (v.ok) ok++;
        }
      }
    return `${ok} of ${all} section boundaries within target`;
  };
  const baseIssues = checks(before);
  writeFileSync(
    path.join("docs", "SPACING_BASELINE.md"),
    head("Section spacing: baseline") +
      `\n**${count(before)}.**\n\n` +
      SPACING_PAGES.map(
        (p) => `## ${p.name} (\`${p.path}\`)\n\n${pageTable(before, p.name)}\n`,
      ).join("\n") +
      `\n## Other checks\n\n${baseIssues.length ? baseIssues.map((i) => `- ${i}`).join("\n") : "None found."}\n`,
  );
  console.log("wrote docs/SPACING_BASELINE.md", count(before));
  const afterFile = path.join(OUT, "after.json");
  if (!existsSync(afterFile)) return;
  const after: Measure[] = JSON.parse(readFileSync(afterFile, "utf8"));
  const cmp = compareBlocks(before, after);
  const issues = checks(after);
  const heights = after.map((a) => {
    const b = before.find((x) => x.page === a.page && x.width === a.width)!;
    return `| ${a.page} | ${a.width} | ${b.height} | ${a.height} | ${a.height - b.height} |`;
  });
  writeFileSync(
    path.join("docs", "SPACING_AFTER.md"),
    head("Section spacing: before → after") +
      `\nEach cell: **before gap → after gap** (after: space inside the first block + inside the next) ✓/✗.\n\n**Before: ${count(before)}. After: ${count(after)}.**\n\n` +
      SPACING_PAGES.map(
        (p) =>
          `## ${p.name} (\`${p.path}\`)\n\n${pageTable(after, p.name, before)}\n`,
      ).join("\n") +
      `\n## Content unchanged\n\nEach block's content area (from its first to its last visible content; the header's whole box) was cropped from the before and after full-page screenshots at ${SHOT_WIDTHS.join(", ")}px and compared pixel by pixel. ${cmp.total - cmp.failed} of ${cmp.total} identical.\n\n` +
      (cmp.lines.length
        ? `| Page | Width | Block | Difference |\n|---|---|---|---|\n${cmp.lines.join("\n")}\n`
        : "") +
      `\n## Other checks (after)\n\nHorizontal scrollbar, overlapping blocks, content closer than 16px across a boundary, anchor targets under the sticky header, console errors:\n\n${issues.length ? issues.map((i) => `- ${i}`).join("\n") : "None found."}\n` +
      `\n## Page heights\n\n| Page | Width | Before | After | Change |\n|---|---|---|---|---|\n${heights.join("\n")}\n`,
  );
  console.log(
    "wrote docs/SPACING_AFTER.md",
    count(after),
    `blocks identical ${cmp.total - cmp.failed}/${cmp.total}`,
    `issues ${issues.length}`,
  );
}

const [cmd, label] = process.argv.slice(2);
if (cmd === "measure")
  measure(label ?? "before").catch((e) => {
    console.error(e);
    process.exit(1);
  });
else if (cmd === "report") report();
else {
  console.error("usage: spacing.ts measure <before|after> | report");
  process.exit(1);
}
