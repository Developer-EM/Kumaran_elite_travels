import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedContent } from '../../src/content/seed-data';
import type { SiteContent } from '../../src/content/types';
import { DEFAULT_GALLERY_COVER_ALT, normalizeGalleryCover, parseGalleryCoverInput } from '../../src/lib/gallery-cover';

const pages = [
  ['about', 'renderAbout'],
  ['services', 'renderServices'],
  ['packages', 'renderPackages'],
  ['destinations', 'renderDestinations'],
  ['gallery', 'renderGallery'],
  ['vehicles', 'renderVehicles'],
  ['contact', 'renderContact'],
] as const;

test('inner page heroes: no visible breadcrumb; the eyebrow label comes first', async () => {
  for (const [file, fn] of pages) {
    const mod = (await import(`../../src/views/pages/${file}`)) as Record<string, (c: SiteContent) => string>;
    const out = mod[fn](seedContent);
    assert.ok(!out.includes('page-breadcrumb'), `${file}: no breadcrumb`);
    assert.ok(out.includes('section-eyebrow eyebrow-gold'), `${file}: eyebrow still there`);
  }
});

test('package detail page keeps its breadcrumb', async () => {
  const { renderPackageDetail } = (await import('../../src/views/pages/package-detail')) as unknown as Record<string, (c: SiteContent, p: unknown) => string>;
  const pkg = seedContent.packages[0];
  const out = renderPackageDetail(seedContent, pkg);
  assert.match(out, /<nav class="page-breadcrumb" aria-label="Breadcrumb">/);
});

test('gallery cover: validated, stored values normalized, empty = no cover', () => {
  assert.deepEqual(normalizeGalleryCover(undefined), { image: null, alt: '' });
  assert.deepEqual(normalizeGalleryCover({ topbar_bg: '#000000' }), { image: null, alt: '' });
  assert.deepEqual(normalizeGalleryCover({ gallery_cover_image: 'javascript:alert(1)' }).image, null);
  assert.equal(normalizeGalleryCover({ gallery_cover_image: ' /assets/ooty.jpg ', gallery_cover_alt: ' Bus ' }).image, '/assets/ooty.jpg');
  assert.deepEqual(parseGalleryCoverInput({ gallery_cover_image: null, gallery_cover_alt: '' }), { data: { gallery_cover_image: null, gallery_cover_alt: '' }, errors: {} });
  assert.ok(parseGalleryCoverInput({ gallery_cover_image: 'ftp://x/y.jpg' }).errors.gallery_cover_image);
  assert.ok(parseGalleryCoverInput({ gallery_cover_image: '/a.jpg', gallery_cover_alt: 'x'.repeat(201) }).errors.gallery_cover_alt);
  assert.equal(parseGalleryCoverInput({ gallery_cover_image: 'https://example.com/a.webp' }).data.gallery_cover_image, 'https://example.com/a.webp');
});

test('gallery page: no cover = unchanged mosaic; a cover renders beside the title with alt fallback', async () => {
  const { renderGallery } = await import('../../src/views/pages/gallery');
  const before = renderGallery(seedContent);
  assert.ok(!before.includes('gl-cover'));
  const n = seedContent.gallery.filter((g) => g.is_published).length;
  const withCover = renderGallery({ ...seedContent, galleryCover: { image: '/assets/hero_vehicle.jpg', alt: '', size: { width: 1264, height: 848 } } });
  const fig = withCover.match(/<figure class="gl-tile gl-cover">\s*<img ([^>]*)>/);
  assert.ok(fig, 'cover figure');
  assert.match(fig![1], new RegExp(`alt="${DEFAULT_GALLERY_COVER_ALT}"`));
  assert.match(fig![1], /width="1264" height="848"/);
  assert.match(fig![1], /srcset="[^"]*_next\/image[^"]*"/);
  assert.match(fig![1], /fetchpriority="high"/);
  // The cover comes right after the title cell, before the photos; every photo is still there.
  assert.ok(withCover.indexOf('gl-cover') < withCover.indexOf('gl-caption'));
  assert.equal((withCover.match(/<figcaption class="gl-caption">/g) ?? []).length, n);
  const alt = renderGallery({ ...seedContent, galleryCover: { image: '/assets/hero_vehicle.jpg', alt: 'Our coach in Munnar' } });
  assert.match(alt, /alt="Our coach in Munnar"/);
});

test('home gallery: photo sizes travel to the carousel for uncropped display', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const gallery = seedContent.gallery.map((g, i) => ({ ...g, image_size: i === 0 ? { width: 800, height: 1200 } : { width: 1600, height: 900 } }));
  const out = renderHome({ ...seedContent, gallery });
  const data = JSON.parse(out.match(/<script type="application\/json" id="polaroidData">([\s\S]*?)<\/script>/)![1]) as { w: number; h: number }[];
  const carousel = gallery.filter((g) => g.show_in_home_carousel);
  assert.equal(data.length, carousel.length);
  assert.deepEqual([data[0].w, data[0].h], [carousel[0].image_size.width, carousel[0].image_size.height]);
  // The stage is sized for the tallest photo (smallest width ÷ height).
  const tallest = Math.min(...carousel.map((g) => g.image_size.width / g.image_size.height));
  assert.match(out, new RegExp(`id="polaroidStage"[^>]*style="--pl-rmin:${tallest.toFixed(4)}"`));
});
