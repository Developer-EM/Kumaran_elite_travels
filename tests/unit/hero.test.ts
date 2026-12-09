import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, FALLBACK_HERO_IMAGE, heroImage, isAnnouncementLive, normalizeAnnouncement, normalizeHero, parseHeroInput } from '../../src/lib/hero';
import { detectVideoType } from '../../src/lib/admin/media';
import { parseAnnouncement } from '../../src/lib/admin/announcement';
import { renderHero, renderHeroPreload } from '../../src/views/hero';
import { renderAnnouncement } from '../../src/views/layout';
import { announcementBar, heroSection } from '../../src/content/seed-data';
import type { HeroSection } from '../../src/content/types';

const base: HeroSection = { ...heroSection };
const sized: HeroSection = { ...base, image: '/assets/a.jpg', image_size: { width: 1376, height: 768 } };
const style = (out: string) => /<section class="home-hero" id="home" style="([^"]*)"/.exec(out)?.[1] ?? '';

// ---------------------------------------------------------------------------------------------
test('normalizeHero: rows from the retired slideshow editor fall back to the first slide', () => {
  const h = normalizeHero({ media_type: 'slideshow', image: null, image_alt: '', slides: [{ image: '/assets/s0.jpg', alt: 'Tea hills' }, { image: '/assets/s1.jpg', alt: '' }] });
  assert.equal(h.image, '/assets/s0.jpg');
  assert.equal(h.image_alt, 'Tea hills');
  assert.equal(h.image_mobile_focus, 50, 'column missing before the migration → centre');
  const own = normalizeHero({ image: '/assets/x.jpg', image_alt: '', slides: [{ image: '/assets/s0.jpg', alt: 'Tea hills' }] });
  assert.equal(own.image_alt, '', "another image does not borrow the slide's description");
});

test('normalizeHero drops unsafe or malformed values', () => {
  const h = normalizeHero({ image: 'javascript:alert(1)', image_mobile: '//evil.test/x.jpg', image_mobile_focus: 140, slides: [{ image: 'data:x', alt: 'a' }] });
  assert.equal(h.image, null);
  assert.equal(h.image_mobile, null);
  assert.equal(h.image_mobile_focus, 50);
  assert.equal(heroImage(h), FALLBACK_HERO_IMAGE, 'the hero is never empty');
});

test('parseHeroInput accepts one image (+ optional phone image) and rejects bad input', () => {
  assert.deepEqual(parseHeroInput({ image: '/assets/a.jpg', image_alt: '', image_mobile_focus: 85 }).errors, {});
  assert.deepEqual(parseHeroInput({ image: 'https://cdn.test/a.webp', image_mobile: '/assets/m.jpg', image_alt: 'x', image_mobile_focus: 0 }).errors, {});
  assert.ok(parseHeroInput({ ...base, image: null }).errors.image);
  assert.ok(parseHeroInput({ ...base, image: 'javascript:alert(1)' }).errors.image);
  assert.ok(parseHeroInput({ ...base, image_mobile: '//evil.test/p.jpg' }).errors.image_mobile);
  assert.ok(parseHeroInput({ ...base, image_alt: 'x'.repeat(201) }).errors.image_alt);
  assert.ok(parseHeroInput({ ...base, image_mobile_focus: 101 }).errors.image_mobile_focus);
  assert.ok(parseHeroInput({ ...base, image_mobile_focus: 2.5 }).errors.image_mobile_focus);
  const { data } = parseHeroInput({ ...sized, slides: [], media_type: 'video' });
  assert.deepEqual(Object.keys(data).sort(), ['image', 'image_alt', 'image_mobile', 'image_mobile_focus'], 'only stored fields; sizes are never saved');
});

// ---------------------------------------------------------------------------------------------
test('hero markup: one slide = one image, visible title, no carousel controls, contact links or curve', () => {
  const out = renderHero(sized).value;
  const section = out.slice(out.indexOf('<section'));
  assert.equal((section.match(/<img\b/g) ?? []).length, 1);
  assert.ok(!/<video|ket-hero-dot|ket-hero-arrow|heroPause|data-src=|aria-roledescription|is-carousel/.test(section), 'no arrows, dots or carousel roles with one slide');
  assert.ok(!/tel:|mailto:|wa\.me|href="\/contact"|<h[2-6]\b|<p\b/i.test(section), 'no contact element or other text on the image');
  assert.ok(!/ket-hero-curve|<path d="M0 0C480/.test(out), 'straight bottom edge: no curve');
  assert.equal((out.match(/<h1\b/g) ?? []).length, 1, 'exactly one h1');
  assert.ok(/<h1 class="ket-hero-title" id="homeHeroTitle">Kumaran Elite Travels/.test(section), 'the h1 is visible, inside the hero');
  assert.ok(section.indexOf('ket-hero-shade') < section.indexOf('<h1'), 'the dark overlay sits under the title');
  assert.ok(/<div class="ket-hero-banner" id="heroCarousel">/.test(section), 'the rounded banner card');
});

test('hero markup: several slides = carousel with labelled slides, arrows, dots; only slide 1 loads at once', () => {
  const out = renderHero(sized, [
    { image: '/assets/ooty.jpg', alt: 'Ooty lake', heading: 'Ooty <hills>' },
    { image: '/assets/munnar.jpg', alt: '', heading: '' },
  ]).value;
  assert.match(out, /<div class="ket-hero-banner is-carousel" id="heroCarousel" role="region" aria-roledescription="carousel" aria-label="[^"]+" data-interval="5">/);
  assert.equal((out.match(/aria-roledescription="slide"/g) ?? []).length, 3);
  assert.match(out, /role="group" aria-roledescription="slide" aria-label="1 of 3">/);
  assert.match(out, /aria-label="3 of 3" aria-hidden="true"/);
  assert.equal((out.match(/fetchpriority="high"/g) ?? []).length, 1, 'only slide 1 is high priority');
  assert.equal((out.match(/data-src="/g) ?? []).length, 2, 'slides 2+ wait for home.js');
  assert.ok(!/<img[^>]*data-src="[^"]*"[^>]* src=/.test(out), 'no src on lazy slides');
  assert.match(out, /alt="Ooty lake" width="1920" height="1080" loading="lazy"/);
  assert.match(out, /<p class="ket-hero-caption">Ooty &lt;hills&gt;<\/p>/, 'heading shown and escaped');
  assert.equal((out.match(/class="ket-hero-caption"/g) ?? []).length, 1, 'no empty caption');
  assert.match(out, /<button type="button" class="ket-hero-arrow ket-hero-arrow--prev" id="heroPrev" aria-controls="heroSlides" aria-label="Previous slide">/);
  assert.match(out, /aria-label="Next slide"/);
  assert.equal((out.match(/class="ket-hero-dot"/g) ?? []).length, 3);
  assert.match(out, /data-slide="0" aria-label="Show slide 1 of 3" aria-pressed="true"/);
  assert.equal((out.match(/<h1\b/g) ?? []).length, 1, 'still exactly one h1');
});

test('hero markup: responsive slide 1 sized to the card, high priority; preload for slide 1 only', () => {
  const out = renderHero(sized, [{ image: '/assets/ooty.jpg', alt: '', heading: '' }]).value;
  assert.ok(!/--hero-w|--hero-ar|--hero-h/.test(out), 'height comes from the viewport (CSS), not from the image');
  assert.match(out, /width="1376" height="768" fetchpriority="high" loading="eager"/);
  // No candidate claims to be wider than the file: 1920 is requested but labelled 1376w (the optimizer does not enlarge).
  assert.ok(out.includes('w=1200&amp;q=75 1200w, /_next/image?url=%2Fassets%2Fa.jpg&amp;w=1920&amp;q=75 1376w"'));
  // Height-led crop on phones (≤ 767 px, 70svh card): 70vh × 1376/768 wide; the card elsewhere.
  assert.ok(out.includes('sizes="(max-width: 767px) 126vh, calc(100vw - 48px)"'));
  const preload = renderHeroPreload(sized).value;
  assert.equal((preload.match(/<link rel="preload" as="image"/g) ?? []).length, 1);
  assert.ok(preload.includes('imagesizes="(max-width: 767px) 126vh, calc(100vw - 48px)"'), 'same sizes as the <img>');
  assert.ok(!/ooty/.test(preload));
});

test('hero markup: phones crop around the focus point, or use the phone image', () => {
  const crop = renderHero({ ...sized, image_mobile_focus: 85 }).value;
  assert.equal(style(crop), '--hero-m-pos: 85% 50%');
  assert.ok(!/<source/.test(crop));

  const withPhone: HeroSection = { ...sized, image_mobile: '/assets/m.jpg', image_mobile_size: { width: 1080, height: 1350 }, image_alt: 'Tea hills' };
  const phone = renderHero(withPhone).value;
  assert.ok(!/style=/.test(phone.slice(phone.indexOf('<section'), phone.indexOf('>', phone.indexOf('<section')))), 'no focus point with a phone image');
  assert.match(phone, /<source media="\(max-width: 767px\)" srcset="\/_next\/image\?url=%2Fassets%2Fm\.jpg[^"]*1080w" sizes="calc\(100vw - 24px\)" width="1080" height="1350">/);
  assert.match(phone, /alt="Tea hills"/);
  assert.match(phone, /sizes="\(max-width: 767px\) calc\(100vw - 24px\), calc\(100vw - 48px\)"/);
  const preload = renderHeroPreload(withPhone).value;
  assert.match(preload, /media="\(max-width: 767px\)"/);
  assert.match(preload, /media="\(min-width: 768px\)"/);
});

test('home: no statistics card and no About block — Services follows the hero directly', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const { seedContent } = await import('../../src/content/seed-data');
  const out = renderHome(seedContent);
  assert.ok(!/ket-stats|statsStrip|stats-strip|Trips Completed|Customer Satisfaction/.test(out), 'no stats card or band');
  assert.ok(!/about-section|id="about"|about-hero-img|about-learn-more|about-pillar/.test(out), 'no Home About block');
  const afterHero = out.slice(out.indexOf('</section>', out.indexOf('<section class="home-hero"')) + '</section>'.length);
  assert.match(afterHero, /^\s*<!-- OUR SERVICES SECTION -->\s*<section class="services-section-home" id="services">/);
  assert.equal((out.match(/<link rel="preload" as="image"/g) ?? []).length, 1, 'the first hero image is preloaded');
});

test('hero search: accessible GET form to /packages inside the banner, before the controls', () => {
  const out = renderHero(sized, [{ image: '/assets/ooty.jpg', alt: '', heading: '' }]).value;
  const banner = out.slice(out.indexOf('<div class="ket-hero-banner'), out.indexOf('</section>'));
  assert.ok(banner.includes('<form class="ket-hero-search" id="heroSearch" role="search" action="/packages" method="get">'));
  assert.match(banner, /<label class="ket-sr-only" for="heroSearchInput">[^<]+<\/label>/);
  assert.ok(banner.includes('id="heroSearchInput" type="search" name="search" placeholder="Search destinations, packages..."'));
  assert.ok(banner.includes('<button class="ket-hero-search-btn" type="submit">Search</button>'));
  assert.match(banner, /<svg class="ket-hero-search-icon"[^>]*aria-hidden="true"/);
  assert.ok(banner.indexOf('heroSearch') < banner.indexOf('ket-hero-controls'));
});

test('header: utility bar with phone and Contact Us only; Enquire pill in the nav and the menu panel', async () => {
  const { renderPackages } = await import('../../src/views/pages/packages');
  const { seedContent } = await import('../../src/content/seed-data');
  const out = renderPackages(seedContent);
  const bar = out.slice(out.indexOf('<div class="ket-utility"'), out.indexOf('<nav class="home-nav"'));
  const phone = seedContent.contact.phones[0];
  assert.ok(bar.includes(`href="tel:${phone.tel}"`) && bar.includes(phone.display));
  assert.ok(bar.includes('href="/contact"') && bar.includes('Contact Us'));
  assert.equal((bar.match(/<a\b/g) ?? []).length, 2, 'two links only');
  assert.ok(!/login|sign in|stores|language|english/i.test(bar));
  assert.ok(!/>\s*(Login|Log in|Stores|English)\s*</i.test(out), 'no Login, Stores or language selector anywhere');
  assert.match(out, /<button type="button" class="nav-cta-gold nav-enquire-btn" data-enquire-service="">Enquire Now<\/button>/);
  assert.match(out, /id="homeMobileMenu"[\s\S]*<button type="button" class="nav-cta-gold nav-enquire-btn--menu" id="menuEnquireBtn">Enquire Now<\/button>/);
  assert.equal((out.match(/class="nav-link-icon"/g) ?? []).length, 8, 'an icon per desktop link');
  assert.ok(out.indexOf('<div class="ket-utility"') < out.indexOf('<nav class="home-nav"'));
});

test('packages page: cards carry search text (name, destination, tags); status hidden by default', async () => {
  const { renderPackages } = await import('../../src/views/pages/packages');
  const { seedContent } = await import('../../src/content/seed-data');
  const out = renderPackages(seedContent);
  assert.ok(out.includes('<p class="ket-search-status" id="packageSearchStatus" role="status" hidden></p>'));
  assert.match(out, /<article class="package-editorial-card" data-category="hills" data-search="ooty getaway ooty[^"]*hill station[^"]*"/);
});

test('hero markup: unknown size still renders; external images are not proxied', () => {
  const out = renderHero({ ...base, image: 'https://other.test/a.jpg', image_alt: '' }).value;
  assert.match(out, /src="https:\/\/other\.test\/a\.jpg"/);
  assert.match(out, /alt=""/);
  assert.equal(style(out), '--hero-m-pos: 85% 50%', 'only the phone focus point');
});

// ---------------------------------------------------------------------------------------------
const ann = { ...announcementBar };
test('announcement: renders only when live, with colours and escaping', () => {
  assert.equal(renderAnnouncement({ ...ann, is_active: false }), '');
  assert.equal(renderAnnouncement({ ...ann, text: '  ' }), '');
  assert.equal(renderAnnouncement({ ...ann, starts_at: '2999-01-01T00:00:00Z' }), '');
  assert.equal(renderAnnouncement({ ...ann, ends_at: '2000-01-01T00:00:00Z' }), '');
  const out = String(renderAnnouncement({ ...ann, text: 'Diwali <b>offer</b>', bg_color: '#c58a16', text_color: '#000000' }));
  assert.match(out, /Diwali &lt;b&gt;offer&lt;\/b&gt;/);
  assert.match(out, /--ann-bg: #c58a16; --ann-fg: #000000/);
  assert.match(out, /aria-label="Dismiss announcement"/);
});

test('announcement: link opens in a new tab only when asked', () => {
  const same = String(renderAnnouncement({ ...ann, link_url: '/packages', link_text: 'See offers' }));
  assert.match(same, /<a href="\/packages">See offers<\/a>/);
  const blank = String(renderAnnouncement({ ...ann, link_url: 'https://x.test', link_new_tab: true }));
  assert.match(blank, /target="_blank" rel="noopener noreferrer">Learn more<span class="ket-sr-only"> \(opens in a new tab\)/);
});

test('announcement: normalize + live window', () => {
  const a = normalizeAnnouncement({ is_active: true, text: 'Hi', bg_color: 'red', text_color: '#FFFFFF' });
  assert.equal(a?.bg_color, '#111113');
  assert.equal(a?.text_color, '#FFFFFF');
  assert.equal(normalizeAnnouncement(null), null);
  assert.ok(isAnnouncementLive(a));
});

test('announcement form: contrast and link rules', () => {
  const form = (v: Record<string, string>) => ({ get: (k: string) => v[k] ?? null, getAll: (k: string) => (v[k] ? [v[k]] : []) });
  const ok = parseAnnouncement(form({ is_active: 'on', text: 'Hello', bg_color: '#111113', text_color: '#ffffff' }));
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data.link_new_tab, false);
  assert.ok(parseAnnouncement(form({ text: 'x', bg_color: '#c58a16', text_color: '#ffffff' })).errors.text_color, 'white on gold is too low');
  assert.ok(parseAnnouncement(form({ text: 'x', bg_color: 'red', text_color: '#ffffff' })).errors.bg_color);
  assert.ok(parseAnnouncement(form({ is_active: 'on', text: '', bg_color: '#111113', text_color: '#ffffff' })).errors.text);
  assert.ok(parseAnnouncement(form({ text: 'x', link_text: 'Go', bg_color: '#111113', text_color: '#ffffff' })).errors.link_url);
  assert.equal(Math.round(contrastRatio('#000000', '#ffffff')), 21);
});

// ---------------------------------------------------------------------------------------------
test('video type detection reads the bytes, not the name', () => {
  const bytes = (s: string, prefix: number[] = []) => new Uint8Array([...prefix, ...Array.from(s, (c) => c.charCodeAt(0))]);
  assert.deepEqual(detectVideoType(bytes('ftypisom', [0, 0, 0, 0x20])), { mime: 'video/mp4', ext: 'mp4' });
  assert.equal(detectVideoType(bytes('ftypavif', [0, 0, 0, 0x20])), null, 'AVIF still image is not a video');
  assert.deepEqual(detectVideoType(bytes('B\u0086\u0081\u0001webm', [0x1a, 0x45, 0xdf, 0xa3])), { mime: 'video/webm', ext: 'webm' });
  assert.equal(detectVideoType(bytes('<html>')), null);
});
