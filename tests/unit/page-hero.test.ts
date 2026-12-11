import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_HERO_KEYS, PAGE_HERO_PAGES, defaultPageHero, fromPageHeroRow, isPageHeroKey, normalizePageHero, pageHeroRow, pageHeroTag, parsePageHeroInput } from '../../src/lib/page-hero';

test('page hero keys: the 7 pages, nothing else', () => {
  assert.deepEqual([...PAGE_HERO_KEYS], ['about', 'services', 'packages', 'destinations', 'gallery', 'vehicles', 'contact']);
  assert.ok(isPageHeroKey('vehicles'));
  assert.ok(!isPageHeroKey('home'));
  assert.ok(!isPageHeroKey('__proto__'));
  assert.equal(pageHeroTag('packages'), 'page-hero:packages');
});

test('defaultPageHero: today’s image; Contact and Gallery start switched off', () => {
  for (const key of PAGE_HERO_KEYS) {
    const h = defaultPageHero(key);
    assert.equal(h.image, PAGE_HERO_PAGES[key].image);
    assert.equal(h.mode, 'single');
    assert.equal(h.interval, 5);
    assert.equal(h.enabled, key !== 'contact' && key !== 'gallery', key);
  }
});

test('normalizePageHero: a missing row or broken values fall back to the page’s image', () => {
  assert.deepEqual(normalizePageHero('packages', null), defaultPageHero('packages'));
  const broken = normalizePageHero('services', { enabled: true, mode: 'single', image: 'javascript:alert(1)', image_alt: 'x', slides: [], interval: 5 });
  assert.equal(broken.image, PAGE_HERO_PAGES.services.image);
  const off = normalizePageHero('contact', { enabled: false, mode: 'single', image: null, slides: [] });
  assert.equal(off.enabled, false);
  const fromRow = normalizePageHero('vehicles', fromPageHeroRow({ enabled: true, mode: 'slideshow', image: '/a.jpg', slides: [{ image: '/a.jpg', alt: 'A' }, { image: '/b.jpg', alt: 'B' }], interval_seconds: 8 }));
  assert.equal(fromRow.mode, 'slideshow');
  assert.equal(fromRow.interval, 8);
});

test('parsePageHeroInput: switch required; an image only when the banner is shown', () => {
  assert.ok(parsePageHeroInput({ mode: 'single', image: '/a.jpg', slides: [], interval: 5 }).errors.enabled);
  assert.deepEqual(parsePageHeroInput({ enabled: false, mode: 'single', image: '', slides: [], interval: 5 }).errors, {});
  assert.ok(parsePageHeroInput({ enabled: true, mode: 'single', image: '', slides: [], interval: 5 }).errors.image);
  assert.ok(parsePageHeroInput({ enabled: true, mode: 'slideshow', image: '/a.jpg', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 }).errors.slides);
  const seven = Array.from({ length: 7 }, (_, i) => ({ image: `/s${i}.jpg`, alt: '' }));
  assert.ok(parsePageHeroInput({ enabled: true, mode: 'slideshow', image: '/a.jpg', slides: seven, interval: 5 }).errors.slides);
  assert.ok(parsePageHeroInput({ enabled: true, mode: 'single', image: '/a.jpg', slides: [], interval: 60 }).errors.interval);
  assert.ok(parsePageHeroInput({ enabled: true, mode: 'single', image: '/a.jpg', image_alt: 'x'.repeat(500), slides: [], interval: 5 }).errors.image_alt);
});

test('pageHeroRow: column names, no extra fields', () => {
  const row = pageHeroRow('about', { ...defaultPageHero('about'), slides: [{ image: '/a.jpg', alt: 'A', width: 10 } as never] });
  assert.deepEqual(Object.keys(row).sort(), ['enabled', 'image', 'image_alt', 'image_mobile', 'interval_seconds', 'mode', 'page_key', 'slides']);
  assert.deepEqual(row.slides, [{ image: '/a.jpg', alt: 'A' }]);
  assert.equal(pageHeroRow('contact', { ...defaultPageHero('contact'), image: '' }).image, null);
});

// --- Public pages -------------------------------------------------------------------------------
import { seedContent } from '../../src/content/seed-data';
import type { SiteContent } from '../../src/content/types';
import type { PageHero, PageHeroKey } from '../../src/lib/page-hero';
import { PAGE_HERO_RENDERERS } from '../../src/views/page-hero-renderers';

const withHero = (key: PageHeroKey, h: Partial<PageHero>): SiteContent => ({ ...seedContent, pageHeroes: { [key]: { ...defaultPageHero(key), ...h } } });
const render = (key: PageHeroKey, c: SiteContent) => PAGE_HERO_RENDERERS[key](c);

test('pages: a new image replaces the original, with a fallback to it and high priority', () => {
  for (const key of ['services', 'packages', 'destinations', 'vehicles', 'about'] as const) {
    const out = render(key, withHero(key, { image: '/assets/new.jpg', image_alt: 'New view' }));
    assert.match(out, /src="[^"]*new[^"]*"/, key);
    assert.match(out, /alt="New view"/, key);
    assert.match(out, /fetchpriority="high"/, key);
    if (key !== 'about') assert.match(out, new RegExp(`data-fallback="${PAGE_HERO_PAGES[key].image}"`), key);
  }
});

test('pages: switched off, no banner image; Contact and Gallery show none by default', () => {
  for (const key of ['services', 'packages', 'destinations'] as const) {
    const off = render(key, withHero(key, { enabled: false }));
    assert.doesNotMatch(off, /kb-banner-img|about-banner-media/, key);
    assert.match(off, /class="kb-banner/, key);
  }
  const veh = render('vehicles', withHero('vehicles', { enabled: false }));
  assert.doesNotMatch(veh, /veh-hero-media/);
  assert.match(veh, /veh-hero-grid veh-hero-grid--text/);
  for (const key of ['contact', 'gallery'] as const) assert.doesNotMatch(render(key, seedContent), /page-hero-banner/, key);
});

test('pages: Contact and Gallery switched on get the compact banner first in <main>', () => {
  for (const key of ['contact', 'gallery'] as const) {
    const out = render(key, withHero(key, { enabled: true, image: '/assets/ooty.jpg', image_alt: 'Hills' }));
    const banner = out.indexOf('class="about-banner page-hero-banner"');
    assert.ok(banner > 0, key);
    assert.ok(banner < out.indexOf(key === 'contact' ? 'class="ct-hero"' : 'class="gl-hero"'), key);
  }
});

test('pages: slideshow markup (slides, dots, later slides lazy) and escaped alt text', () => {
  const slides = [
    { image: '/assets/a.jpg', alt: 'One' },
    { image: '/assets/b.jpg', alt: '"><script>alert(1)</script>' },
    { image: '/assets/c.jpg', alt: 'Three' },
  ];
  const out = render('packages', withHero('packages', { mode: 'slideshow', slides, interval: 7 }));
  assert.match(out, /id="packagesBannerSlides" data-banner-slides data-interval="7"/);
  assert.equal(out.match(/class="about-banner-slide/g)?.length, 3);
  assert.equal(out.match(/class="about-banner-dot"/g)?.length, 3);
  assert.equal(out.match(/fetchpriority="high"/g)?.length, 1);
  assert.equal(out.match(/data-src="/g)?.length, 2);
  assert.doesNotMatch(out, /<script>alert/);
  assert.match(out, /&quot;&gt;&lt;script&gt;/);
});
