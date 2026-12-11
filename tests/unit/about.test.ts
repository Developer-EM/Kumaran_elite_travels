import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_ABOUT_BANNER_IMAGE, normalizeAboutBanner, parseAboutBannerInput } from '../../src/lib/about-banner';
import { aboutPage, seedContent } from '../../src/content/seed-data';
import type { AboutPageContent, SiteContent } from '../../src/content/types';

const withBanner = (banner: unknown): SiteContent => ({ ...seedContent, about: { ...aboutPage, banner: banner as AboutPageContent['banner'] } });
const render = async (c: SiteContent) => (await import('../../src/views/pages/about')).renderAbout(c);
const flat = (s: string) => s.replace(/\s+/g, ' ');

// ---------------------------------------------------------------------------------------------
test('normalizeAboutBanner: documents without a banner use the existing About hero image', () => {
  const b = normalizeAboutBanner(aboutPage);
  assert.equal(b.mode, 'single');
  assert.equal(b.image, aboutPage.hero.image);
  assert.equal(b.image_alt, aboutPage.hero.image_alt);
  assert.equal(b.interval, 5);
  assert.deepEqual(b.slides, []);
  assert.equal(normalizeAboutBanner({ hero: { ...aboutPage.hero, image: '' } }).image, FALLBACK_ABOUT_BANNER_IMAGE);
});

test('normalizeAboutBanner: a slideshow with fewer than 2 usable slides shows the single image; bad values get defaults', () => {
  const b = normalizeAboutBanner({
    hero: aboutPage.hero,
    banner: { mode: 'slideshow', image: 'javascript:alert(1)', image_mobile: null, image_alt: '', slides: [{ image: '/a.jpg', alt: 'A' }, { image: '', alt: '' }], interval: 99 },
  });
  assert.equal(b.mode, 'single');
  assert.equal(b.image, aboutPage.hero.image);
  assert.equal(b.interval, 5);
  const ok = normalizeAboutBanner({ hero: aboutPage.hero, banner: { mode: 'slideshow', image: '/x.jpg', image_mobile: null, image_alt: '', slides: [{ image: '/a.jpg', alt: 'A' }, { image: '/b.jpg', alt: 'B' }], interval: 7 } });
  assert.equal(ok.mode, 'slideshow');
  assert.equal(ok.interval, 7);
});

test('parseAboutBannerInput: validates mode, images, slide count and interval', () => {
  assert.deepEqual(parseAboutBannerInput({ mode: 'single', image: '/assets/a.jpg', image_alt: 'A', slides: [], interval: 5 }).errors, {});
  assert.equal(parseAboutBannerInput({ mode: 'single', image: '', slides: [], interval: 5 }).errors.image, 'Upload or choose an image.');
  assert.ok(parseAboutBannerInput({ mode: 'single', image: 'http://x/a.jpg', slides: [], interval: 5 }).errors.image);
  assert.ok(parseAboutBannerInput({ mode: 'video', image: '/a.jpg', slides: [], interval: 5 }).errors.mode);
  assert.ok(parseAboutBannerInput({ mode: 'slideshow', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 }).errors.slides, 'needs 2');
  const seven = Array.from({ length: 7 }, (_, i) => ({ image: `/s${i}.jpg`, alt: '' }));
  assert.ok(parseAboutBannerInput({ mode: 'slideshow', slides: seven, interval: 5 }).errors.slides, 'at most 6');
  assert.ok(parseAboutBannerInput({ mode: 'slideshow', slides: [{ image: '/a.jpg' }, { image: '' }], interval: 5 }).errors['slides.1.image']);
  for (const bad of [2, 11, 4.5, 'x']) assert.ok(parseAboutBannerInput({ mode: 'single', image: '/a.jpg', slides: [], interval: bad }).errors.interval, String(bad));
  const ok = parseAboutBannerInput({ mode: 'slideshow', image: '', slides: [{ image: '/a.jpg', alt: ' A ' }, { image: '/b.jpg', alt: '' }], interval: '3' });
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.data.slides, [{ image: '/a.jpg', alt: 'A' }, { image: '/b.jpg', alt: '' }]);
  assert.equal(ok.data.interval, 3);
});

// ---------------------------------------------------------------------------------------------
test('About page: compact banner with one image area, no arch/inset images, no stats strip', async () => {
  const out = await render(seedContent);
  const banner = out.slice(out.indexOf('<section class="about-banner">'), out.indexOf('about-story"'));
  assert.equal((banner.match(/<img class="about-banner-img"/g) ?? []).length, 1);
  assert.match(banner, /fetchpriority="high" loading="eager"/);
  assert.match(banner, /srcset="\/_next\/image\?url=%2Fassets%2Fabout_hero\.jpg&amp;w=640&amp;q=75 640w/);
  assert.match(banner, /<h1 class="about-banner-title">Trichy&#39;s Trusted Partner for <span class="gold-accent">South India<\/span> Journeys<\/h1>/);
  assert.ok(banner.includes('SINCE 2012 • TIRUCHIRAPPALLI'));
  assert.ok(!banner.includes('Ministry of Tourism') && !banner.includes('emblem_of_india'), 'no Ministry badge in the banner');
  assert.ok(!out.includes('about-banner-badge'));
  assert.ok(!/about-banner-dots/.test(banner), 'no dots for a single image');
  for (const gone of ['arch-frame-main', 'arch-frame-inset', 'hero-visual-arch', 'heritage.jpg', 'stats-strip', 'statsStrip', 'ss-number', 'curve-divider--warm-to-white', 'curve-divider--dark-to-white']) {
    assert.ok(!out.includes(gone), `no ${gone}`);
  }
});

test('About page: every existing text is still on the page', async () => {
  const out = flat(await render(seedContent));
  const a = aboutPage;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;');
  const texts = [
    a.hero.description,
    ...a.hero.actions.map((x) => x.label),
    ...a.hero.meta.map((m) => m.text),
    a.story.pill_title,
    a.story.pill_subtitle,
    a.story.eyebrow,
    a.story.title,
    ...a.story.paragraphs,
    ...a.story.actions.map((x) => x.label),
    a.purpose.eyebrow,
    a.purpose.title,
    a.purpose.lead,
    ...a.purpose.panels.flatMap((p) => [p.title, p.text, p.icon]),
    a.why.eyebrow,
    a.why.title,
    a.why.lead,
    ...a.why.pillars.flatMap((p) => [p.title, p.text, p.icon]),
    ...a.why.commitments.flatMap((p) => [p.kicker, p.title, p.text]),
    a.cta.eyebrow,
    a.cta.title,
  ];
  for (const t of texts) assert.ok(out.includes(esc(t)), `missing: ${t}`);
});

test('About page: story image comes before its text; why-us items are a numbered list', async () => {
  const out = await render(seedContent);
  const story = out.slice(out.indexOf('about-story"'));
  assert.ok(story.indexOf('about-story-figure') < story.indexOf(aboutPage.story.eyebrow) && story.indexOf(aboutPage.story.eyebrow) > 0);
  // The story image comes right after the banner, full width (no container around it).
  assert.match(out, /<\/section>\s*<!-- STORY[^>]*-->\s*<section class="about-story">\s*<div class="about-story-figure">\s*<img /);
  assert.equal((out.match(/<h1[\s>]/g) ?? []).length, 1, 'one h1');
  const standards = out.slice(out.indexOf('<ol class="about-commit-list"'));
  assert.deepEqual([...standards.matchAll(/<span class="about-commit-num" aria-hidden="true">(\d\d)<\/span>/g)].map((m) => m[1]), ['01', '02', '03']);
  const list = out.slice(out.indexOf('<ol class="why-list">'), out.indexOf('</ol>'));
  assert.equal((list.match(/<li class="why-row">/g) ?? []).length, 4);
  assert.deepEqual([...list.matchAll(/<span class="why-num" aria-hidden="true">(\d\d)<\/span>/g)].map((m) => m[1]), ['01', '02', '03', '04']);
  assert.equal((out.match(/<div class="mv-half">/g) ?? []).length, 2);
});

test('About page: slideshow loads only the first slide up front; dots are buttons, hidden until JS starts', async () => {
  const out = await render(
    withBanner({
      mode: 'slideshow',
      image: '/assets/about_hero.jpg',
      image_mobile: null,
      image_alt: '',
      slides: [
        { image: '/assets/s1.jpg', alt: 'One', size: { width: 2000, height: 700 } },
        { image: '/assets/s2.jpg', alt: 'Two' },
        { image: '/assets/s3.jpg', alt: '' },
      ],
      interval: 6,
    }),
  );
  const media = out.slice(out.indexOf('id="aboutBannerSlides"'), out.indexOf('about-banner-shade'));
  assert.match(media, /data-interval="6"/);
  assert.equal((media.match(/<img class="about-banner-img" src=/g) ?? []).length, 1, 'only slide 1 has a src');
  assert.equal((media.match(/<img class="about-banner-img" data-src=/g) ?? []).length, 2);
  assert.match(media, /alt="One" width="2000" height="700"( data-fallback="[^"]+")? fetchpriority="high"/);
  assert.equal((media.match(/aria-hidden="true"/g) ?? []).length, 2, 'inactive slides hidden from screen readers');
  assert.match(media, /<div class="about-banner-dots" role="group" aria-label="Banner slides" hidden>/);
  assert.equal((media.match(/<button type="button" class="about-banner-dot" aria-label="Show slide \d of 3"/g) ?? []).length, 3);
});

test('Stats strip: only the Home page renders the statistics', async () => {
  const pages: [string, string][] = [
    ['about', (await import('../../src/views/pages/about')).renderAbout(seedContent)],
    ['services', (await import('../../src/views/pages/services')).renderServices(seedContent)],
    ['packages', (await import('../../src/views/pages/packages')).renderPackages(seedContent)],
    ['destinations', (await import('../../src/views/pages/destinations')).renderDestinations(seedContent)],
    ['vehicles', (await import('../../src/views/pages/vehicles')).renderVehicles(seedContent)],
    ['contact', (await import('../../src/views/pages/contact')).renderContact(seedContent)],
  ];
  for (const [name, html] of pages) {
    assert.ok(!/statsStrip|stats-strip|ket-stats|Trips Completed/.test(html), `${name} has no stats`);
  }
  const home = (await import('../../src/views/pages/home')).renderHome(seedContent);
  assert.ok(!/statsStrip|stats-strip|ket-stats|Trips Completed/.test(home), 'home has no stats card either');
});
