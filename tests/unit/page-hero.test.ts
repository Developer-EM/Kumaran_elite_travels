import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_HERO_KEYS, PAGE_HERO_PAGES, defaultPageHero, fromPageHeroRow, isPageHeroKey, normalizePageHero, pageHeroRow, pageHeroTag, parsePageHeroInput } from '../../src/lib/page-hero';

test('page hero keys: the 7 pages and the Booking page, nothing else', () => {
  assert.deepEqual([...PAGE_HERO_KEYS], ['about', 'services', 'packages', 'destinations', 'gallery', 'vehicles', 'contact', 'booking']);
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

const TEXT = { eyebrow: 'E', heading: 'A heading', highlight: '', description: '', buttons: [], trust_enabled: false, trust: [] };

test('parsePageHeroInput: switch required; an image only when the banner is shown', () => {
  assert.ok(parsePageHeroInput('services', { ...TEXT, mode: 'single', image: '/a.jpg', slides: [], interval: 5 }).errors.enabled);
  assert.deepEqual(parsePageHeroInput('services', { ...TEXT, enabled: false, mode: 'single', image: '', slides: [], interval: 5 }).errors, {});
  assert.ok(parsePageHeroInput('services', { ...TEXT, enabled: true, mode: 'single', image: '', slides: [], interval: 5 }).errors.image);
  assert.ok(parsePageHeroInput('services', { ...TEXT, enabled: true, mode: 'slideshow', image: '/a.jpg', slides: [{ image: '/a.jpg', alt: '' }], interval: 5 }).errors.slides);
  const seven = Array.from({ length: 7 }, (_, i) => ({ image: `/s${i}.jpg`, alt: '' }));
  assert.ok(parsePageHeroInput('services', { ...TEXT, enabled: true, mode: 'slideshow', image: '/a.jpg', slides: seven, interval: 5 }).errors.slides);
  assert.ok(parsePageHeroInput('services', { ...TEXT, enabled: true, mode: 'single', image: '/a.jpg', slides: [], interval: 60 }).errors.interval);
  assert.ok(parsePageHeroInput('services', { ...TEXT, enabled: true, mode: 'single', image: '/a.jpg', image_alt: 'x'.repeat(500), slides: [], interval: 5 }).errors.image_alt);
});

test('pageHeroRow: column names, no extra fields', () => {
  const row = pageHeroRow('about', { ...defaultPageHero('about'), ...PAGE_HERO_PAGES.about.text, slides: [{ image: '/a.jpg', alt: 'A', width: 10 } as never] });
  assert.deepEqual(Object.keys(row).sort(), [
    'buttons', 'description', 'enabled', 'eyebrow', 'heading', 'highlight', 'image', 'image_alt', 'image_mobile', 'interval_seconds', 'mode', 'page_key', 'slides', 'trust_enabled', 'trust_items',
  ]);
  assert.deepEqual(row.slides, [{ image: '/a.jpg', alt: 'A' }]);
  assert.equal(pageHeroRow('contact', { ...defaultPageHero('contact'), ...PAGE_HERO_PAGES.contact.text, image: '' }).image, null);
  // Pages without buttons or a trust row store none.
  const plain = pageHeroRow('services', { ...defaultPageHero('services'), ...PAGE_HERO_PAGES.services.text, description: '' });
  assert.equal(plain.buttons, null);
  assert.equal(plain.trust_items, null);
  assert.equal(plain.description, null);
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
  assert.doesNotMatch(veh, /about-banner-media|veh-hero-media/);
  assert.match(veh, /<div class="about-banner veh-banner">/);
  assert.match(veh, /Well-Maintained <span class="gold-accent">Vehicles<\/span> for Every Trip/);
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

// --- Hero texts -----------------------------------------------------------------------------------
import { findHighlight, mergeHeroText, normalizeStoredText, parseHeroTextInput, splitStarTitle } from '../../src/lib/page-hero-text';
import { defaultHeroText, heroTitle, resolveHeroText } from '../../src/views/page-hero';

test('splitStarTitle / findHighlight: "*words*" and case-insensitive matching', () => {
  assert.deepEqual(splitStarTitle('Connect With *Kumaran Elite* Travels'), { heading: 'Connect With Kumaran Elite Travels', highlight: 'Kumaran Elite' });
  assert.deepEqual(splitStarTitle('No accent'), { heading: 'No accent', highlight: '' });
  assert.deepEqual(findHighlight('South India Tour Packages', 'tour packages'), { start: 12, end: 25 });
  assert.equal(findHighlight('South India Tour Packages', 'Kerala'), null);
  assert.equal(findHighlight('South India', '  '), null);
});

test('heroTitle: highlight in gold, none when not in the heading, HTML always escaped', () => {
  assert.equal(String(heroTitle({ heading: 'Complete Travel & Taxi Services in Trichy', highlight: 'Taxi Services' })), 'Complete Travel &amp; <span class="gold-accent">Taxi Services</span> in Trichy');
  assert.equal(String(heroTitle({ heading: 'Plain heading', highlight: 'missing' })), 'Plain heading');
  const evil = String(heroTitle({ heading: '<img src=x onerror=alert(1)> <b>Bold</b>', highlight: '<b>' }));
  assert.doesNotMatch(evil, /<img|<b>/);
  assert.match(evil, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test('parseHeroTextInput: heading required and ≤120, label ≤60, description ≤400, links checked', () => {
  const parts = { buttons: 2, trust: true };
  const ok = { eyebrow: 'X', heading: 'H', highlight: 'Z', description: 'D', buttons: [], trust_enabled: true, trust: [] };
  assert.deepEqual(parseHeroTextInput(ok, parts).errors, {}, 'a highlight not in the heading is not an error');
  assert.ok(parseHeroTextInput({ ...ok, heading: '   ' }, parts).errors.heading);
  assert.ok(parseHeroTextInput({ ...ok, heading: 'h'.repeat(121) }, parts).errors.heading);
  assert.deepEqual(parseHeroTextInput({ ...ok, heading: 'h'.repeat(120) }, parts).errors, {});
  assert.ok(parseHeroTextInput({ ...ok, eyebrow: 'e'.repeat(61) }, parts).errors.eyebrow);
  assert.ok(parseHeroTextInput({ ...ok, description: 'd'.repeat(401) }, parts).errors.description);
  const btn = (b: object) => parseHeroTextInput({ ...ok, buttons: [b] }, parts).errors;
  assert.deepEqual(btn({ label: 'Go', href: '/contact', show: true }), {});
  assert.deepEqual(btn({ label: 'Go', href: 'https://wa.me/91', show: true }), {});
  assert.deepEqual(btn({ label: '', href: '', show: false }), {}, 'a hidden empty button is fine');
  assert.ok(btn({ label: 'Go', href: 'javascript:alert(1)', show: true })['buttons.0.href']);
  assert.ok(btn({ label: 'Go', href: '//evil.example', show: true })['buttons.0.href']);
  assert.ok(btn({ label: '', href: '/x', show: true })['buttons.0.label']);
  const six = Array.from({ length: 6 }, (_, i) => ({ text: `T${i}` }));
  assert.ok(parseHeroTextInput({ ...ok, trust: six }, parts).errors.trust);
  assert.ok(parseHeroTextInput({ ...ok, trust: [{ text: '' }] }, parts).errors['trust.0.text']);
  // A page without buttons or a trust row: whatever is sent for them is dropped.
  const plain = parseHeroTextInput({ ...ok, buttons: [{ label: 'x', href: 'bad', show: true }], trust: six }, { buttons: 0, trust: false });
  assert.deepEqual(plain.errors, {});
  assert.deepEqual(plain.data.buttons, []);
  assert.deepEqual(plain.data.trust, []);
});

test('stored texts over the current text; empty values fall back', () => {
  const base = PAGE_HERO_PAGES.packages.text;
  assert.deepEqual(mergeHeroText(base, normalizeStoredText({ heading: '', eyebrow: null })), base);
  const m = mergeHeroText(base, normalizeStoredText({ heading: 'New heading', description: '  ' }));
  assert.equal(m.heading, 'New heading');
  assert.equal(m.highlight, '', 'the old highlight does not carry over to a new heading');
  assert.equal(m.description, base.description);
  assert.deepEqual(normalizeStoredText({ trust_items: [{ text: 'A' }], trust_enabled: false }), { trust: [{ text: 'A', icon: 'fas fa-check-circle' }], trust_enabled: false });
});

test('defaultHeroText: About and Contact read their page documents', () => {
  const about = defaultHeroText('about', seedContent);
  assert.equal(about.heading, "Trichy's Trusted Partner for South India Journeys");
  assert.equal(about.highlight, 'South India');
  assert.equal(about.buttons.length, 2);
  assert.equal(about.trust.length, 3);
  assert.deepEqual(defaultHeroText('about', seedContent), PAGE_HERO_PAGES.about.text, 'code default = seed document');
  assert.deepEqual(defaultHeroText('contact', seedContent), PAGE_HERO_PAGES.contact.text);
  const edited = { ...seedContent, contactPage: { ...seedContent.contactPage, hero: { ...seedContent.contactPage.hero, title: 'Talk *To Us*' } } };
  assert.deepEqual([resolveHeroText('contact', edited).heading, resolveHeroText('contact', edited).highlight], ['Talk To Us', 'To Us']);
});

test('pages: saved texts are shown, escaped; buttons and trust row follow their switches', () => {
  const text = { eyebrow: 'NEW <LABEL>', heading: 'Brand New Heading', highlight: 'New', description: 'Desc <b>x</b>' };
  for (const key of PAGE_HERO_KEYS) {
    const out = render(key, withHero(key, { text }));
    assert.match(out, /NEW &lt;LABEL&gt;/, key);
    assert.match(out, /Brand <span class="gold-accent">New<\/span> Heading/, key);
    assert.match(out, /Desc &lt;b&gt;x&lt;\/b&gt;/, key);
  }
  const about = render('about', withHero('about', { text: { buttons: [{ label: 'Call', href: '/contact', show: true }, { label: 'Hidden', href: '/x', show: false }], trust_enabled: false, trust: [{ text: 'Fast', icon: 'fas fa-bolt' }] } }));
  assert.match(about, />Call</);
  assert.doesNotMatch(about, /Hidden/);
  assert.doesNotMatch(about, /about-trust/);
  const aboutTrust = render('about', withHero('about', { text: { trust_enabled: true, trust: [{ text: 'Fast', icon: 'fas fa-bolt' }] } }));
  assert.match(aboutTrust, /<i class="fas fa-bolt" aria-hidden="true"><\/i> Fast/);
  const gallery = render('gallery', withHero('gallery', { text: { buttons: [{ label: 'See fleet', href: '/vehicles', show: true }] } }));
  assert.match(gallery, /<a href="\/vehicles" class="btn-pill-gold gl-btn">See fleet<\/a>/);
});
