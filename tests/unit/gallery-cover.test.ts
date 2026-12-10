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

test('gallery page: a cover comes right after the title, whole, and is not counted as a photo', async () => {
  const { renderGallery } = await import('../../src/views/pages/gallery');
  const before = renderGallery(seedContent);
  assert.ok(!before.includes('gl-cover'));
  const n = seedContent.gallery.filter((g) => g.is_published).length;
  const withCover = renderGallery({ ...seedContent, galleryCover: { image: '/assets/hero_vehicle.jpg', alt: '', size: { width: 1264, height: 848 } } });
  const fig = withCover.match(/<figure class="gl-tile gl-cover"[^>]*>\s*<img ([^>]*)>/);
  assert.ok(fig, 'cover figure');
  assert.match(fig![1], new RegExp(`alt="${DEFAULT_GALLERY_COVER_ALT}"`));
  assert.match(fig![1], /width="1264" height="848"/);
  assert.match(fig![1], /srcset="[^"]*_next\/image[^"]*"/);
  assert.match(fig![1], /fetchpriority="high"/);
  // The cover comes right after the title cell, before the photos; every photo is still there.
  assert.ok(withCover.indexOf('gl-cover') < withCover.indexOf('gl-caption'));
  assert.equal((withCover.match(/data-gl-photo/g) ?? []).length, n);
  assert.match(withCover, /--ratio:1264 \/ 848;--rows:68/);
  const alt = renderGallery({ ...seedContent, galleryCover: { image: '/assets/hero_vehicle.jpg', alt: 'Our coach in Munnar' } });
  assert.match(alt, /alt="Our coach in Munnar"/);
});

test('home gallery: photo sizes travel to the carousel, and never size the stage', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const gallery = seedContent.gallery.map((g, i) => ({ ...g, image_size: i === 0 ? { width: 800, height: 1200 } : { width: 1600, height: 900 } }));
  const out = renderHome({ ...seedContent, gallery });
  const data = JSON.parse(out.match(/<script type="application\/json" id="polaroidData">([\s\S]*?)<\/script>/)![1]) as { w: number; h: number }[];
  const carousel = gallery.filter((g) => g.show_in_home_carousel);
  assert.equal(data.length, carousel.length);
  assert.deepEqual([data[0].w, data[0].h], [carousel[0].image_size.width, carousel[0].image_size.height]);
  // Every card is the same size (home.css: --gallery-photo-ratio), whatever the photos' shapes.
  assert.doesNotMatch(out, /id="polaroidStage"[^>]*style=/);
});

test('gallery page: every published photo in the admin order, newest first on a tie, hidden ones left out', async () => {
  const { GALLERY_PAGE_SIZE, renderGallery } = await import('../../src/views/pages/gallery');
  const photo = (title: string, sort_order: number, created_at: string, over = {}) => ({ ...seedContent.gallery[0], title, caption: '', sort_order, created_at, is_published: true, image_size: { width: 900, height: 1600 }, ...over });
  const labels = (out: string) => [...out.matchAll(/data-gl-photo[^>]*aria-label="([^"]*)"/g)].map((m) => m[1]);
  const out = renderGallery({
    ...seedContent,
    gallery: [photo('C', 110, '2026-01-01'), photo('old', 100, '2026-01-01'), photo('secret', 1, '2026-01-01', { is_published: false }), photo('', 100, '2026-03-01', { image_size: null }), photo('mid', 100, '2026-02-01')],
  });
  assert.deepEqual(labels(out), ['View photo 1 of 4', 'View photo 2 of 4: mid', 'View photo 3 of 4: old', 'View photo 4 of 4: C']);
  assert.equal((out.match(/<figcaption/g) ?? []).length, 3, 'no caption without a title');
  assert.equal((out.match(/gl-unsized/g) ?? []).length, 1);
  assert.ok(!out.includes('data-gl-more'));

  const many = renderGallery({ ...seedContent, gallery: Array.from({ length: GALLERY_PAGE_SIZE + 6 }, (_, i) => photo(`P${i}`, i, '2026-01-01')) });
  assert.equal(labels(many).length, GALLERY_PAGE_SIZE + 6);
  assert.equal((many.match(/<figure [^>]* hidden>/g) ?? []).length, 6);
  assert.ok(many.includes('data-gl-more'));
});
