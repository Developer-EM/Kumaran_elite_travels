import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedContent } from '../../src/content/seed-data';
import { isValidServiceLink, resolveServiceLink } from '../../src/lib/service-links';

const targets = { packageSlugs: ['ooty-tour'], serviceSectionSlugs: ['airport-transfers'] };

test('service card links: existing pages and sections are kept', () => {
  for (const ok of [
    '/services',
    '/packages',
    '/vehicles',
    '/contact',
    '/',
    '/services#svc-airport-transfers',
    '/services#all-services',
    '/packages#packages-list',
    '/vehicles#fleet-listing',
    '/packages/ooty-tour',
    '/packages?search=temple',
    'https://example.com/page',
  ]) {
    assert.equal(resolveServiceLink(ok, targets), ok, ok);
  }
});

test('service card links: missing pages, sections or bad values fall back to /services', () => {
  for (const bad of [
    null,
    '',
    '   ',
    '/booking?service=airport',
    '/booking',
    '/services/airport-transfers',
    '/services#svc-unknown',
    '/services#airport-transfers',
    '/packages/unknown',
    '/vehicles#tempo',
    '/vehicles?search=bus',
    'http://example.com',
    'javascript:alert(1)',
    'services',
  ]) {
    assert.equal(resolveServiceLink(bad, targets), '/services', String(bad));
    assert.equal(isValidServiceLink(bad, targets), false, String(bad));
  }
});

test('home: every Our Services card links to an existing page or section', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const html = renderHome(seedContent);
  const grid = html.slice(html.indexOf('id="services-grid"'), html.indexOf('<!-- TOP DESTINATIONS -->'));
  const hrefs = [...grid.matchAll(/<a href="([^"]+)" class="svc-card"/g)].map((m) => m[1].replace(/&#x23;|&#35;/g, '#'));
  assert.ok(hrefs.length > 0);
  const sections = new Set(seedContent.services.filter((s) => s.show_on_services_page).map((s) => `svc-${s.slug}`));
  for (const h of hrefs) {
    assert.ok(!h.startsWith('/booking'), h);
    const [path, hash] = h.split('#');
    assert.ok(['/services', '/packages', '/vehicles', '/contact'].includes(path.split('?')[0]), h);
    if (hash) assert.ok(path === '/services' && sections.has(hash), h);
  }
});

test('home gallery: only featured photos; the whole section is left out when none are featured', async () => {
  const { renderHome } = await import('../../src/views/pages/home');
  const g = seedContent.gallery[0];
  const featured = renderHome({ ...seedContent, gallery: [{ ...g, show_in_home_carousel: true }, { ...g, id: 'x2', title: 'Not featured', image: '/assets/not-featured.jpg', show_in_home_carousel: false }] });
  assert.match(featured, /<section class="gallery-section[^"]*" id="gallery"/);
  const data = JSON.parse(/<script type="application\/json" id="polaroidData">([\s\S]*?)<\/script>/.exec(featured)![1]);
  assert.equal(data.length, 1);
  assert.ok(!featured.includes('/assets/not-featured.jpg'));

  const none = renderHome({ ...seedContent, gallery: seedContent.gallery.map((x) => ({ ...x, show_in_home_carousel: false })) });
  assert.ok(!none.includes('id="gallery"'));
  assert.ok(!none.includes('Moments From Our Journeys'));
  assert.match(none, /<\/section>\s*<!-- CUSTOMER REVIEWS -->/);
});
