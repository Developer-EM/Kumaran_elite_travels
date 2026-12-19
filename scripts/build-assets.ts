/**
 * Production CSS and JS for the public pages, run by next.config.ts during `next build`:
 *   - CSS: each page type's files joined into one, unused rules removed, minified
 *   - JS: each file minified
 *   - images: every photo in public/assets as WebP in the sizes the pages ask for, and as AVIF (about a
 *     third smaller) from 640 px for the large photos at the top of a page
 * written to public/dist/<name>.<content hash>.<ext> (git-ignored, cached for a year). Returns
 * { "home.css": "/dist/home.ab12cd34.css", … }, which layout.ts reads. In development the original
 * files in public/css and public/js are used as they are, and images go through /_next/image.
 *
 * Why the site's own photos are resized here and not by /_next/image: in Next.js 15, when a visitor
 * leaves while /_next/image is reading a local file for the first time, that address can stop
 * answering for everybody until the server restarts. Uploaded photos (Supabase) are not affected.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { transformSync } from 'esbuild';
import { PurgeCSS } from 'purgecss';
import sharp from 'sharp';

export type AssetManifest = Record<string, string>;
/** "/assets/ooty.jpg" → [its files' common start, the widths made]: `${start}-${width}.webp` */
export type LocalImages = Record<string, [string, number[]]>;

/** Every width src/lib/images.ts and layout.ts ask for (the photo's own width is added). */
const AVIF_MIN_WIDTH = 640;
const IMAGE_WIDTHS = [32, 48, 64, 96, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048];

/** Same files, in the same order, as layout.ts links in development. */
export const CSS_BUNDLES: Record<string, string[]> = {
  'home.css': ['fonts.css', 'style.css', 'home.css', 'site-extras.css'],
  'inner.css': ['fonts.css', 'home.css', 'pages.css', 'site-extras.css'],
};
const TARGET = ['chrome100', 'safari15', 'firefox100'];

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

export async function buildAssets(root: string): Promise<AssetManifest> {
  const pub = join(root, 'public');
  const out = join(pub, 'dist');
  mkdirSync(out, { recursive: true });
  const manifest: AssetManifest = {};
  const emit = (name: string, code: string) => {
    const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
    const [base, ext] = [name.replace(/\.\w+$/, ''), name.split('.').pop()];
    writeFileSync(join(out, `${base}.${hash}.${ext}`), code);
    manifest[name] = `/dist/${base}.${hash}.${ext}`;
  };

  // A rule is kept when its class or id appears anywhere in the page templates, scripts or content
  // helpers. Names built at run time (`gl-${x}`, 'veh-' + x) keep every rule with that prefix.
  const sources = [...files(join(root, 'src', 'views')), ...files(join(root, 'src', 'lib')), ...files(join(root, 'src', 'content')), ...files(join(pub, 'js'))];
  const text = sources.map((f) => readFileSync(f, 'utf8')).join('\n');
  const prefixes = new Set<string>();
  for (const m of text.matchAll(/([A-Za-z][\w-]*-)\$\{/g)) prefixes.add(m[1]);
  for (const m of text.matchAll(/([A-Za-z][\w-]*-)['"`]\s*\+/g)) prefixes.add(m[1]);

  for (const [name, list] of Object.entries(CSS_BUNDLES)) {
    const css = list.map((f) => readFileSync(join(pub, 'css', f), 'utf8')).join('\n');
    const [purged] = await new PurgeCSS().purge({
      content: [{ raw: text, extension: 'ts' }],
      css: [{ raw: css }],
      defaultExtractor: (s) => s.match(/[A-Za-z0-9_-]+/g) ?? [],
      // fa-*: icon names also come from the CMS.
      safelist: { standard: [/^fa[srb]?$/, /^fa-/, ...[...prefixes].map((p) => new RegExp(`^${p}`))] },
      keyframes: false,
      fontFace: false,
      variables: false,
    });
    emit(name, transformSync(purged.css, { loader: 'css', minify: true, target: TARGET, legalComments: 'inline' }).code);
  }
  for (const f of readdirSync(join(pub, 'js'))) {
    emit(f, transformSync(readFileSync(join(pub, 'js', f), 'utf8'), { loader: 'js', minify: true, target: TARGET }).code);
  }
  return manifest;
}

/** "/assets/ooty.jpg" → [width, height] of the file itself, for src/lib/image-size.ts. */
export async function buildImageSizes(root: string): Promise<Record<string, [number, number]>> {
  const dir = join(root, 'public', 'assets');
  const names = readdirSync(dir).filter((n) => /\.(jpe?g|png|webp|avif)$/i.test(n));
  return Object.fromEntries(
    await Promise.all(
      names.map(async (n): Promise<[string, [number, number]]> => {
        const { width, height } = await sharp(readFileSync(join(dir, n))).metadata();
        return [`/assets/${n}`, [width, height]];
      }),
    ),
  );
}

export async function buildImages(root: string): Promise<LocalImages> {
  const out = join(root, 'public', 'dist', 'img');
  mkdirSync(out, { recursive: true });
  const result: LocalImages = {};
  for (const f of readdirSync(join(root, 'public', 'assets')).filter((n) => /\.(jpe?g|png|webp|avif)$/i.test(n))) {
    const bytes = readFileSync(join(root, 'public', 'assets', f));
    const natural = (await sharp(bytes).metadata()).width ?? 0;
    const widths = [...IMAGE_WIDTHS.filter((w) => w < natural), natural];
    const start = `${f.replace(/\.\w+$/, '')}.${createHash('sha256').update(bytes).digest('hex').slice(0, 10)}`;
    await Promise.all(
      widths.map(async (w) => {
        const file = join(out, `${start}-${w}`);
        if (!existsSync(`${file}.webp`)) writeFileSync(`${file}.webp`, await sharp(bytes).resize({ width: w }).webp({ quality: 75, effort: 5 }).toBuffer());
        // Quality 55: what /_next/image uses for AVIF at its default quality.
        if (w >= AVIF_MIN_WIDTH && !existsSync(`${file}.avif`)) writeFileSync(`${file}.avif`, await sharp(bytes).resize({ width: w }).avif({ quality: 55 }).toBuffer());
      }),
    );
    result[`/assets/${f}`] = [`/dist/img/${start}`, widths];
  }
  return result;
}
