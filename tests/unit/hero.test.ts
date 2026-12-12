import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, FALLBACK_HERO_IMAGE, heroImage, isAnnouncementLive, normalizeAnnouncement, normalizeHero, parseHeroInput } from '../../src/lib/hero';
import { detectVideoType } from '../../src/lib/admin/media';
import { DEFAULT_TOPBAR_BG, normalizeSiteSettings, parseSiteSettingsInput, readableTextOn } from '../../src/lib/site-settings';
import { renderHero, renderHeroPreload } from '../../src/views/hero';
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
  // One slide image, plus the Ministry of Tourism logo chip.
  assert.equal((section.match(/<img class="ket-hero-img"/g) ?? []).length, 1);
  assert.equal((section.match(/<img\b/g) ?? []).length, 2);
  assert.ok(!/<video|ket-hero-dot|ket-hero-arrow|heroPause|data-src=|aria-roledescription|is-carousel/.test(section), 'no arrows, dots or carousel roles with one slide');
  assert.ok(!/tel:|mailto:|wa\.me|href="\/contact"|<h[2-6]\b|<p\b/i.test(section), 'no contact element or other text on the image');
  assert.ok(!/ket-hero-curve|<path d="M0 0C480/.test(out), 'straight bottom edge: no curve');
  assert.equal((out.match(/<h1\b/g) ?? []).length, 1, 'exactly one h1');
  assert.ok(/<h1 class="ket-hero-title" id="homeHeroTitle">Kumaran Elite Travels/.test(section), 'the h1 is visible, inside the hero');
  assert.ok(section.indexOf('ket-hero-shade') < section.indexOf('<h1'), 'the dark overlay sits under the title');
  assert.ok(/<div class="ket-hero-banner" id="heroCarousel">/.test(section), 'the rounded banner card');
});

test('hero markup: Ministry of Tourism logo, once, outside the slides, sized, normal priority', () => {
  const out = renderHero(sized, [{ image: '/assets/ooty.jpg', alt: '', heading: '' }]).value;
  const logo = out.match(/<div class="ket-hero-mot"><img [^>]*><\/div>/g) ?? [];
  assert.equal(logo.length, 1, 'one logo for every slide');
  assert.match(logo[0], /src="\/assets\/ministry-of-tourism@2x\.png"/);
  assert.match(logo[0], /alt="Ministry of Tourism, Government of India"/);
  assert.match(logo[0], /width="285" height="140"/);
  assert.doesNotMatch(logo[0], /fetchpriority|loading="lazy"/);
  assert.ok(out.indexOf('ket-hero-mot') > out.indexOf('id="heroSlides"') && out.indexOf('ket-hero-mot') > out.lastIndexOf('ket-hero-slide'), 'outside the slides');
  assert.ok(out.indexOf('fetchpriority="high"') < out.indexOf('ket-hero-mot'), 'after the first slide image');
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

test('header: utility bar with phones and Contact Us only; Enquire pill in the nav and the menu panel', async () => {
  const { renderPackages } = await import('../../src/views/pages/packages');
  const { seedContent } = await import('../../src/content/seed-data');
  const out = renderPackages(seedContent);
  const bar = out.slice(out.indexOf('<div class="ket-utility"'), out.indexOf('<nav class="home-nav"'));
  const phone = seedContent.contact.phones[0];
  assert.ok(bar.includes(`href="tel:${phone.tel}"`) && bar.includes(phone.display));
  assert.ok(bar.includes('href="/contact"') && bar.includes('Contact Us'));
  assert.equal((bar.match(/<a\b/g) ?? []).length, 3, 'two phone links and Contact Us only');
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
test('announcement bar: removed from every page, even when the stored bar is switched on', async () => {
  const { seedContent } = await import('../../src/content/seed-data');
  assert.ok(isAnnouncementLive(normalizeAnnouncement({ ...announcementBar })), 'the stored bar is on');
  const pages = [
    (await import('../../src/views/pages/home')).renderHome(seedContent),
    (await import('../../src/views/pages/packages')).renderPackages(seedContent),
  ];
  for (const out of pages) {
    assert.ok(!/ket-announcement|ketAnnouncement|has-announcement|Dismiss announcement|ket-ann-dismissed/.test(out));
    assert.ok(!out.includes(announcementBar.text));
  }
});

test('top bar: both phone numbers (divider between), one when only one is set; admin colour with readable text', async () => {
  const { seedContent } = await import('../../src/content/seed-data');
  const { renderPackages } = await import('../../src/views/pages/packages');
  const bar = (out: string) => out.slice(out.indexOf('<div class="ket-utility"'), out.indexOf('<nav class="home-nav"'));
  const [p1, p2] = seedContent.contact.phones;
  const two = bar(renderPackages(seedContent));
  assert.ok(two.includes(`href="tel:${p1.tel}"`) && two.includes(`href="tel:${p2.tel}"`));
  assert.match(two, /<span class="ket-utility-sep" aria-hidden="true"><\/span>/);
  assert.ok(!/style=/.test(two.slice(0, two.indexOf('>'))), 'default colour: no inline variables');
  const one = bar(renderPackages({ ...seedContent, contact: { ...seedContent.contact, phones: [p1] } }));
  assert.equal((one.match(/tel:/g) ?? []).length, 1);
  assert.ok(!one.includes('ket-utility-sep'));
  const dark = bar(renderPackages({ ...seedContent, contact: { ...seedContent.contact, topbar_bg: '#0B1F3A' } }));
  assert.match(dark, /<div class="ket-utility" aria-label="Quick contact" style="--ket-topbar-bg: #0b1f3a; --ket-topbar-fg: #ffffff">/);
  const light = bar(renderPackages({ ...seedContent, contact: { ...seedContent.contact, topbar_bg: '#f5c85b' } }));
  assert.match(light, /--ket-topbar-fg: #000000/);
  const bad = bar(renderPackages({ ...seedContent, contact: { ...seedContent.contact, topbar_bg: 'red;"><script>' } }));
  assert.ok(!/style=|script/.test(bad.slice(0, bad.indexOf('>') + 1)), 'invalid colour falls back to the default');
});

test('site settings: hex validated, default white, text colour keeps 4.5:1 on any background', () => {
  assert.deepEqual(normalizeSiteSettings(undefined), { topbar_bg: DEFAULT_TOPBAR_BG });
  assert.deepEqual(normalizeSiteSettings({ topbar_bg: '#ABCDEF' }), { topbar_bg: '#abcdef' });
  assert.equal(normalizeSiteSettings({ topbar_bg: 'blue' }).topbar_bg, DEFAULT_TOPBAR_BG);
  assert.deepEqual(parseSiteSettingsInput({ topbar_bg: '#111113' }), { data: { topbar_bg: '#111113' }, errors: {} });
  assert.ok(parseSiteSettingsInput({ topbar_bg: '#fff' }).errors.topbar_bg);
  for (let v = 0; v <= 255; v += 5) {
    const h = v.toString(16).padStart(2, '0');
    for (const bg of [`#${h}${h}${h}`, `#${h}0000`, `#00${h}00`, `#0000${h}`, `#ff${h}00`]) {
      assert.ok(contrastRatio(bg, readableTextOn(bg)) >= 4.5, `${bg} → ${readableTextOn(bg)}`);
    }
  }
});

test('mobile menu markup: hamburger controls a nav panel (no separate close button); desktop WhatsApp button', async () => {
  const { seedContent } = await import('../../src/content/seed-data');
  const out = (await import('../../src/views/pages/packages')).renderPackages(seedContent);
  assert.match(out, /<button type="button" class="home-hamburger" id="homeHamburger" aria-label="Open menu"\s+aria-controls="homeMobileMenu" aria-expanded="false">/);
  assert.match(out, /<nav class="home-mobile-menu" id="homeMobileMenu" aria-label="Site menu">/);
  const start = out.indexOf('<nav class="home-mobile-menu"');
  const menu = out.slice(start, out.indexOf('</nav>', start));
  assert.ok(!/aria-modal|close-menu/.test(menu) && !out.includes('homeCloseMenu'));
  assert.ok(menu.includes('id="menuEnquireBtn"'));
  assert.match(out, /<script src="\/js\/menu\.js\?v=\d+" defer><\/script>/);
  assert.match(out, /<a href="https:\/\/wa\.me\/918940262025\?text=Hi%20Kumaran%20Elite%20Travels%2C%20I%20would%20like%20to%20make%20an%20enquiry\." target="_blank" rel="noopener noreferrer" class="whatsapp-fab"\s+aria-label="[^"]+">/);
  assert.ok(!out.includes('enquirySideTab') && !out.includes('enquiry-side-tab'), 'no floating Enquiry side tab');
  assert.ok(out.includes('id="whatsappFloatingTab"'), 'mobile WhatsApp tab still rendered');
  // Under 1024 px: an icon-only Enquire button right before the hamburger.
  assert.match(out, /<button type="button" class="nav-enquire-icon" id="navEnquireIcon" aria-label="Enquire now"><i class="fas fa-paper-plane" aria-hidden="true"><\/i><\/button>\s+<button type="button" class="home-hamburger"/);
});

test('home: one "Write a Google review" link; gallery photos get a srcset', async () => {
  const { seedContent } = await import('../../src/content/seed-data');
  const { renderHome } = await import('../../src/views/pages/home');
  const url = 'https://g.page/r/example/review';
  const out = renderHome({ ...seedContent, homeSections: { ...seedContent.homeSections, google_review_url: url } });
  assert.equal(out.split('reviews-google-btn').length - 1, 1, 'rendered once');
  assert.ok(!out.includes('reviews-google-row'));
  const data = JSON.parse(out.match(/<script type="application\/json" id="polaroidData">([\s\S]*?)<\/script>/)![1]);
  assert.ok(data.length > 0 && data.every((d: { set?: string; image: string }) => typeof d.set === 'string'));
  assert.ok(data.some((d: { set: string }) => / 1080w/.test(d.set)), 'local photos get resized sources');
});

// ---------------------------------------------------------------------------------------------
test('video type detection reads the bytes, not the name', () => {
  const bytes = (s: string, prefix: number[] = []) => new Uint8Array([...prefix, ...Array.from(s, (c) => c.charCodeAt(0))]);
  assert.deepEqual(detectVideoType(bytes('ftypisom', [0, 0, 0, 0x20])), { mime: 'video/mp4', ext: 'mp4' });
  assert.equal(detectVideoType(bytes('ftypavif', [0, 0, 0, 0x20])), null, 'AVIF still image is not a video');
  assert.deepEqual(detectVideoType(bytes('B\u0086\u0081\u0001webm', [0x1a, 0x45, 0xdf, 0xa3])), { mime: 'video/webm', ext: 'webm' });
  assert.equal(detectVideoType(bytes('<html>')), null);
});
