import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GALLERY_COLOR, DEFAULT_GOOGLE_REVIEW_URL, isHttpsUrl, MAX_HERO_SLIDES, normalizeHomeSections, parseHomeSectionsInput } from '../../src/lib/home-sections';

test('no saved document = the current look (dark colour, default Google link)', () => {
  for (const doc of [undefined, null, {}, 'junk']) {
    assert.deepEqual(normalizeHomeSections(doc), { hero_slides: [], gallery_background: { mode: 'color', color: DEFAULT_GALLERY_COLOR }, google_review_url: DEFAULT_GOOGLE_REVIEW_URL });
  }
  assert.equal(DEFAULT_GALLERY_COLOR, '#171719');
  assert.equal(DEFAULT_GOOGLE_REVIEW_URL, 'https://g.page/r/CRXlIEHOCYp6EAI/review');
});

test('saved values are used; broken ones fall back safely', () => {
  assert.deepEqual(normalizeHomeSections({ gallery_background: { mode: 'blur', color: '#AABBCC' }, google_review_url: 'https://example.com/r' }), {
    hero_slides: [],
    gallery_background: { mode: 'blur', color: '#aabbcc' },
    google_review_url: 'https://example.com/r',
  });
  const broken = normalizeHomeSections({ gallery_background: { mode: 'video', color: 'red' }, google_review_url: 'javascript:alert(1)' });
  assert.deepEqual(broken.gallery_background, { mode: 'color', color: DEFAULT_GALLERY_COLOR });
  assert.equal(broken.google_review_url, '');
  // Saved empty = the admin hid the button.
  assert.equal(normalizeHomeSections({ google_review_url: '' }).google_review_url, '');
});

test('Google review link: https only', () => {
  for (const ok of ['https://g.page/r/CRXlIEHOCYp6EAI/review', 'https://www.google.com/maps/place/x?y=1']) assert.ok(isHttpsUrl(ok), ok);
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT://x', 'http://g.page/r/x', 'data:text/html,x', '//g.page/x', '/review', 'https://', 'https://a b.com', 'https://x.com/"><script>', 'https://user:pw@x.com', 'mailto:a@b.c']) {
    assert.equal(isHttpsUrl(bad), false, bad);
    assert.ok(parseHomeSectionsInput({ google_review_url: bad }).errors.google_review_url, bad);
  }
  assert.deepEqual(parseHomeSectionsInput({ google_review_url: '  ' }), { data: { google_review_url: '' }, errors: {} });
});

test('Gallery background input: mode and #RRGGBB are validated; keys are independent', () => {
  assert.deepEqual(parseHomeSectionsInput({ gallery_background: { mode: 'blur', color: '#1A2B3C' } }), { data: { gallery_background: { mode: 'blur', color: '#1a2b3c' } }, errors: {} });
  const bad = parseHomeSectionsInput({ gallery_background: { mode: 'x', color: '#fff' } });
  assert.ok(bad.errors['gallery_background.mode']);
  assert.ok(bad.errors['gallery_background.color']);
  assert.equal(bad.data.gallery_background, undefined);
  assert.ok(parseHomeSectionsInput({}).errors.form);
  assert.ok(parseHomeSectionsInput(null).errors.form);
});

test('hero slides: stored list is cleaned (unsafe or empty images skipped, at most five)', () => {
  const slides = normalizeHomeSections({
    hero_slides: [
      { image: '/assets/ooty.jpg', alt: ' Tea hills ', heading: ' Ooty ' },
      { image: 'javascript:alert(1)', alt: 'x', heading: 'x' },
      { image: '', alt: 'empty' },
      'junk',
      ...Array.from({ length: 8 }, (_, i) => ({ image: `/assets/s${i}.jpg` })),
    ],
  }).hero_slides;
  assert.equal(slides.length, MAX_HERO_SLIDES);
  assert.deepEqual(slides[0], { image: '/assets/ooty.jpg', alt: 'Tea hills', heading: 'Ooty' });
  assert.deepEqual(slides[1], { image: '/assets/s0.jpg', alt: '', heading: '' });
  assert.deepEqual(normalizeHomeSections({ hero_slides: 'nope' }).hero_slides, []);
});

test('hero slides input: images required and safe, text limits, independent of other keys', () => {
  const ok = parseHomeSectionsInput({ hero_slides: [{ image: '/assets/a.jpg', alt: 'A', heading: 'Kodaikanal' }] });
  assert.deepEqual(ok, { data: { hero_slides: [{ image: '/assets/a.jpg', alt: 'A', heading: 'Kodaikanal' }] }, errors: {} });
  assert.deepEqual(parseHomeSectionsInput({ hero_slides: [] }), { data: { hero_slides: [] }, errors: {} }, 'no extra slides = single image');
  assert.ok(parseHomeSectionsInput({ hero_slides: [{ image: '' }] }).errors['hero_slides.0.image']);
  assert.ok(parseHomeSectionsInput({ hero_slides: [{ image: '//evil.test/x.jpg' }] }).errors['hero_slides.0.image']);
  assert.ok(parseHomeSectionsInput({ hero_slides: [{ image: '/a.jpg', heading: 'x'.repeat(81) }] }).errors['hero_slides.0.heading']);
  assert.ok(parseHomeSectionsInput({ hero_slides: [{ image: '/a.jpg', alt: 'x'.repeat(201) }] }).errors['hero_slides.0.alt']);
  assert.ok(parseHomeSectionsInput({ hero_slides: Array.from({ length: 6 }, () => ({ image: '/a.jpg' })) }).errors.hero_slides);
});
