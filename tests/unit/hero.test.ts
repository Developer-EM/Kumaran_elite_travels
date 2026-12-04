import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, FALLBACK_HERO_IMAGE, heroImage, isAnnouncementLive, normalizeAnnouncement, normalizeHero, parseHeroInput } from '../../src/lib/hero';
import { detectVideoType } from '../../src/lib/admin/media';
import { parseAnnouncement } from '../../src/lib/admin/announcement';
import { renderHero } from '../../src/views/hero';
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
test('hero markup: one image — no slideshow, video, dots, pause button, text, contact links or curve', () => {
  const out = renderHero(sized).value;
  const section = out.slice(out.indexOf('<section'));
  assert.equal((section.match(/<img\b/g) ?? []).length, 1);
  assert.ok(!/<video|ket-hero-slide|ket-hero-dot|heroPause|data-src=/.test(section));
  assert.ok(!/tel:|mailto:|wa\.me|href="\/contact"|<h[1-6]\b|<p\b/i.test(section), 'no contact element or text on the image');
  assert.ok(!/ket-hero-curve|<path d="M0 0C480/.test(out), 'straight bottom edge: no curve');
  assert.ok(/<h1 class="ket-sr-only">/.test(out), 'page keeps a (visually hidden) h1');
});

test('hero markup: full-bleed responsive image, high priority, no aspect-ratio sizing', () => {
  const out = renderHero(sized).value;
  assert.ok(!/--hero-w|--hero-ar|--hero-h/.test(out), 'height comes from the viewport (CSS), not from the image');
  assert.match(out, /width="1376" height="768" fetchpriority="high" loading="eager"/);
  assert.ok(!/loading="lazy"/.test(out));
  // No candidate claims to be wider than the file: 1920 is requested but labelled 1376w (the optimizer does not enlarge).
  assert.ok(out.includes('w=1200&amp;q=75 1200w, /_next/image?url=%2Fassets%2Fa.jpg&amp;w=1920&amp;q=75 1376w"'));
  assert.ok(out.includes('sizes="(max-width: 767px) 117vh, 100vw"'));
});

test('hero markup: phones crop around the focus point, or use the phone image', () => {
  const crop = renderHero({ ...sized, image_mobile_focus: 85 }).value;
  assert.equal(style(crop), '--hero-m-pos: 85% 50%');
  assert.ok(!/<source/.test(crop));

  const phone = renderHero({ ...sized, image_mobile: '/assets/m.jpg', image_mobile_size: { width: 1080, height: 1350 }, image_alt: 'Tea hills' }).value;
  assert.ok(!/style=/.test(phone.slice(phone.indexOf('<section'), phone.indexOf('>', phone.indexOf('<section')))), 'no focus point with a phone image');
  assert.match(phone, /<source media="\(max-width: 767px\)" srcset="\/_next\/image\?url=%2Fassets%2Fm\.jpg[^"]*1080w" sizes="100vw" width="1080" height="1350">/);
  assert.match(phone, /alt="Tea hills"/);
  assert.match(phone, /sizes="100vw"/);
});

test('home stats: one card, semantic list, final values as text for screen readers and no-JS', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const { seedContent } = await import('../../src/content/seed-data');
  const out = renderHome(seedContent);
  const card = out.slice(out.indexOf('<section class="ket-stats"'), out.indexOf('</section>', out.indexOf('<section class="ket-stats"')));
  const flat = card.replace(/\s+/g, ' ');
  assert.ok(flat.startsWith('<section class="ket-stats" id="statsStrip" aria-label="Our achievements"> <ul class="ket-stats-list">'));
  assert.equal((card.match(/<li class="ket-stat">/g) ?? []).length, 4);
  assert.ok(
    flat.includes(
      '<span class="ket-stat-num" aria-hidden="true"><span class="ket-stat-final">10,000+</span><span class="ket-stat-count" data-target="10000" data-suffix="+">10,000+</span></span> <span class="ket-sr-only">10,000+</span> <span class="ket-stat-label">Trips Completed</span>',
    ),
  );
  assert.ok(flat.includes('>98%</span></span> <span class="ket-sr-only">98%</span> <span class="ket-stat-label">Customer Satisfaction</span>'));
  assert.ok(!/stats-strip/.test(out), 'no black stats band on the home page');
});

test('hero search: accessible GET form to /packages inside the image frame', () => {
  const out = renderHero(sized).value;
  const frame = out.slice(out.indexOf('<div class="ket-hero-frame">'), out.indexOf('</section>'));
  assert.ok(frame.includes('<form class="ket-hero-search" id="heroSearch" role="search" action="/packages" method="get">'));
  assert.match(frame, /<label class="ket-sr-only" for="heroSearchInput">[^<]+<\/label>/);
  assert.ok(frame.includes('id="heroSearchInput" type="search" name="search" placeholder="Search destinations, packages..."'));
  assert.ok(frame.includes('<button class="ket-hero-search-btn" type="submit">Search</button>'));
  assert.match(frame, /<svg class="ket-hero-search-icon"[^>]*aria-hidden="true"/);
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
