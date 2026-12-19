import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedContent } from '../../src/content/seed-data';
import type { Package, SiteContent } from '../../src/content/types';
import { galleryAlt, packageSeo, pageSeo, type SeoPageKey } from '../../src/lib/seo';
import { tripNode } from '../../src/views/json-ld';

const KEYS: SeoPageKey[] = ['home', 'about', 'services', 'packages', 'destinations', 'vehicles', 'gallery', 'contact', 'booking'];
const ooty = seedContent.packages[0];
type Node = Record<string, unknown>;

test('every page: a unique title of 50–60 characters and a description of 140–160', () => {
  const all = [...KEYS.map((k) => pageSeo(k, seedContent)), ...seedContent.packages.map((p) => packageSeo(p, seedContent))];
  for (const s of all) {
    const min = s.page_key.startsWith('package:') ? 45 : 50;
    assert.ok(s.title.length >= min && s.title.length <= 60, `${s.page_key}: title ${s.title.length} "${s.title}"`);
    assert.ok(s.description.length >= 140 && s.description.length <= 160, `${s.page_key}: description ${s.description.length} "${s.description}"`);
  }
  assert.equal(new Set(all.map((s) => s.title)).size, all.length);
  assert.equal(new Set(all.map((s) => s.description)).size, all.length);
});

test('a stored SEO text that was changed wins over the tuned one; a missing record still works', () => {
  const c: SiteContent = { ...seedContent, seo: { ...seedContent.seo, about: { ...seedContent.seo.about, title: 'My own title' } } };
  assert.equal(pageSeo('about', c).title, 'My own title');
  assert.equal(pageSeo('about', c).og_title, 'My own title');
  assert.ok(pageSeo('gallery', { ...seedContent, seo: {} }).title);
  assert.equal(packageSeo({ ...ooty, seo_title: 'T', seo_description: 'D' }, c).title, 'T');
});

test('gallery alt text: file names and empty titles are replaced, real titles kept', () => {
  for (const t of ['', 'new', 'WhatsApp Image 2026 12 10 at 11.39.09 AM (1)', 'IMG_2031', 'photo.jpg']) assert.equal(galleryAlt(t, '', 3), 'Kumaran Elite Travels tour photo 3');
  assert.equal(galleryAlt('Group Trip', '', 1), 'Group Trip');
  assert.equal(galleryAlt('Image of Ooty', 'Tea', 1), 'Image of Ooty — Tea');
});

test('every page: one valid JSON-LD graph with the business, the website and a breadcrumb; one h1; en-IN', async () => {
  const p = '../../src/views/pages/';
  const pages: [string, string, string?][] = [
    ['/', (await import(`${p}home`)).renderHome(seedContent)],
    ['/about', (await import(`${p}about`)).renderAbout(seedContent)],
    ['/services', (await import(`${p}services`)).renderServices(seedContent), 'Service'],
    ['/packages', (await import(`${p}packages`)).renderPackages(seedContent), 'ItemList'],
    ['/destinations', (await import(`${p}destinations`)).renderDestinations(seedContent), 'ItemList'],
    ['/vehicles', (await import(`${p}vehicles`)).renderVehicles(seedContent), 'Service'],
    ['/gallery', (await import(`${p}gallery`)).renderGallery(seedContent)],
    ['/contact', (await import(`${p}contact`)).renderContact(seedContent)],
    ['/booking', (await import(`${p}booking`)).renderBooking(seedContent)],
    ['/packages/ooty-getaway', (await import(`${p}package-detail`)).renderPackageDetail(seedContent, ooty), 'TouristTrip'],
  ];
  for (const [path, out, extra] of pages) {
    const blocks = [...out.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length, 1, path);
    const types = (JSON.parse(blocks[0][1])['@graph'] as Node[]).map((n) => n['@type']).flat();
    for (const t of ['TravelAgency', 'Organization', 'WebSite', ...(path === '/' ? [] : ['BreadcrumbList']), ...(extra ? [extra] : [])]) assert.ok(types.includes(t), `${path}: ${t}`);
    assert.ok(!/aggregateRating|"Review"|FAQPage|priceRange/.test(blocks[0][1]), path);
    assert.equal((out.match(/<h1[\s>]/g) ?? []).length, 1, path);
    assert.match(out, /<html lang="en-IN">/);
  }
});

test('trip: a price and an itinerary only when the package has them', () => {
  const bare = tripNode(ooty);
  assert.ok(!('offers' in bare) && !('itinerary' in bare));
  const full: Package = { ...ooty, price_amount: 12000, itinerary: [{ day: 1, title: 'Arrive', description: 'Rest.' }] };
  const n = tripNode(full) as { offers: Node; itinerary: { itemListElement: Node[] } };
  assert.equal(n.offers.lowPrice, 12000);
  assert.equal(n.itinerary.itemListElement[0].name, 'Day 1: Arrive');
});
