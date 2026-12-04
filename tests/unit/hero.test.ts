import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, effectiveHero, isAnnouncementLive, normalizeAnnouncement, normalizeHero, parseHeroInput } from '../../src/lib/hero';
import { detectVideoType } from '../../src/lib/admin/media';
import { parseAnnouncement } from '../../src/lib/admin/announcement';
import { renderHero } from '../../src/views/hero';
import { renderAnnouncement } from '../../src/views/layout';
import { announcementBar, heroSection } from '../../src/content/seed-data';
import type { HeroSection } from '../../src/content/types';

const slides = (n: number) => Array.from({ length: n }, (_, i) => ({ image: `/assets/s${i}.jpg`, alt: '' }));
const base: HeroSection = { ...heroSection };

// ---------------------------------------------------------------------------------------------
test('normalizeHero reads rows written before the media migration', () => {
  const h = normalizeHero({ slides: slides(3), background_video_url: 'https://x.test/v.mp4', eyebrow: 'old' });
  assert.equal(h.media_type, 'slideshow');
  assert.equal(h.video_url, 'https://x.test/v.mp4');
  assert.equal(h.slide_interval, 5);
  assert.equal(h.slides.length, 3);
});

test('normalizeHero drops unsafe or malformed URLs', () => {
  const h = normalizeHero({ media_type: 'image', image: 'javascript:alert(1)', poster: '//evil.test/x.jpg', slides: [{ image: 'data:x', alt: 'a' }] });
  assert.equal(h.image, null);
  assert.equal(h.poster, null);
  assert.deepEqual(h.slides, []);
});

test('effectiveHero always renders something', () => {
  assert.equal(effectiveHero({ ...base, media_type: 'slideshow', slides: slides(1) }).media_type, 'image');
  assert.equal(effectiveHero({ ...base, media_type: 'video', video_url: null }).media_type, 'image');
  const empty = effectiveHero({ ...base, media_type: 'image', image: null, slides: [], poster: null });
  assert.equal(empty.image, '/assets/hero_bg_1.jpg');
  assert.equal(effectiveHero({ ...base, media_type: 'video', video_url: '/v.mp4' }).media_type, 'video');
});

test('parseHeroInput: valid input for each mode', () => {
  assert.deepEqual(parseHeroInput({ ...base, media_type: 'image', image: '/assets/a.jpg' }).errors, {});
  assert.deepEqual(parseHeroInput({ ...base, media_type: 'video', video_url: 'https://cdn.test/v.webm' }).errors, {});
  assert.deepEqual(parseHeroInput({ ...base, media_type: 'slideshow', slides: slides(8), slide_interval: 30 }).errors, {});
});

test('parseHeroInput: rejects incomplete or unsafe input', () => {
  assert.ok(parseHeroInput({ ...base, media_type: 'image', image: null }).errors.image);
  assert.ok(parseHeroInput({ ...base, media_type: 'video', video_url: null }).errors.video_url);
  assert.ok(parseHeroInput({ ...base, media_type: 'slideshow', slides: slides(1) }).errors.slides);
  assert.ok(parseHeroInput({ ...base, media_type: 'slideshow', slides: slides(9) }).errors.slides);
  assert.ok(parseHeroInput({ ...base, slide_interval: 1 }).errors.slide_interval);
  assert.ok(parseHeroInput({ ...base, slide_interval: 2.5 }).errors.slide_interval);
  assert.ok(parseHeroInput({ ...base, media_type: 'gif' }).errors.media_type);
  assert.ok(parseHeroInput({ ...base, image: 'javascript:alert(1)' }).errors.image);
  assert.ok(parseHeroInput({ ...base, poster: '//evil.test/p.jpg' }).errors.poster);
  assert.ok(parseHeroInput({ ...base, image_alt: 'x'.repeat(201) }).errors.image_alt);
  assert.ok(parseHeroInput({ ...base, slides: [{ image: '"><script>', alt: '' }, ...slides(2)] }).errors['slides.0.image']);
});

// ---------------------------------------------------------------------------------------------
test('hero markup: media only — no text, links or badge; curved edge present', () => {
  for (const h of [
    { ...base, media_type: 'image' as const, image: '/assets/a.jpg' },
    { ...base, media_type: 'video' as const, video_url: '/v.mp4' },
    { ...base, media_type: 'slideshow' as const, slides: slides(3) },
  ]) {
    const out = renderHero(h).value;
    const section = out.slice(out.indexOf('<section'));
    assert.ok(!/<a\b|<h[1-6]\b|<p\b|emblem|Ministry/i.test(section), `no text or links in ${h.media_type} hero`);
    assert.ok(out.includes('class="ket-hero-curve"'), 'curve');
    assert.ok(/<h1 class="ket-sr-only">/.test(out), 'page keeps a (visually hidden) h1 outside the hero');
  }
});

test('hero markup: image mode is responsive, high priority, mobile source, admin alt', () => {
  const out = renderHero({ ...base, media_type: 'image', image: '/assets/a.jpg', image_mobile: '/assets/m.jpg', image_alt: 'Tea hills' }).value;
  assert.match(out, /fetchpriority="high" loading="eager"/);
  assert.match(out, /srcset="\/_next\/image\?url=%2Fassets%2Fa\.jpg&amp;w=640&amp;q=75 640w/);
  assert.match(out, /<source media="\(max-width: 767px\)" srcset="\/_next\/image\?url=%2Fassets%2Fm\.jpg/);
  assert.match(out, /alt="Tea hills"/);
  assert.ok(!/loading="lazy"/.test(out));
});

test('hero markup: decorative image gets empty alt; external images are not proxied', () => {
  const out = renderHero({ ...base, media_type: 'image', image: 'https://other.test/a.jpg', image_alt: '' }).value;
  assert.match(out, /src="https:\/\/other\.test\/a\.jpg"/);
  assert.match(out, /alt=""/);
});

test('hero markup: slideshow fetches only the first slide; dots are buttons', () => {
  const out = renderHero({ ...base, media_type: 'slideshow', slides: slides(4), slide_interval: 7 }).value;
  assert.equal((out.match(/<img[^>]* src=/g) ?? []).length, 1, 'one real src');
  assert.equal((out.match(/data-src=/g) ?? []).length, 3, 'three deferred');
  assert.match(out, /data-interval="7000"/);
  assert.equal((out.match(/<button type="button" class="ket-hero-dot/g) ?? []).length, 4);
  assert.match(out, /aria-label="Show slide 2 of 4"/);
  assert.match(out, /id="heroPause"/);
});

test('hero markup: video autoplays muted inline with poster and reduced-motion guard', () => {
  const out = renderHero({ ...base, media_type: 'video', video_url: '/v.webm', poster: '/assets/p.jpg' }).value;
  assert.match(out, /<video class="ket-hero-video" autoplay muted loop playsinline preload="metadata"/);
  assert.match(out, /poster="\/_next\/image\?url=%2Fassets%2Fp\.jpg/);
  assert.match(out, /type="video\/webm"/);
  assert.match(out, /aria-hidden="true"/);
  assert.match(out, /prefers-reduced-motion: reduce/);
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
