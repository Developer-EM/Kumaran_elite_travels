import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedContent } from '../../src/content/seed-data';
import type { Package, SiteContent } from '../../src/content/types';

const views = () => import('../../src/views/pages/packages');
const detail = () => import('../../src/views/pages/package-detail');
const ooty = () => seedContent.packages.find((p) => p.slug === 'ooty-getaway') as Package;
const withPackage = (p: Partial<Package>): SiteContent => ({
  ...seedContent,
  packages: seedContent.packages.map((x) => (x.slug === 'ooty-getaway' ? { ...x, ...p } : x)),
});

// ---------------------------------------------------------------------------------------------
test('navbar: Services is a plain link (no dropdown) on desktop and in the mobile menu', async () => {
  const out = (await views()).renderPackages(seedContent);
  assert.ok(!/nav-dropdown|dropdown-menu|dropdown-arrow/.test(out));
  assert.match(out, /<div class="home-nav-links">[\s\S]*<a href="\/services"><svg class="nav-link-icon"[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span class="nav-link-label">Services<\/span><\/a>[\s\S]*<\/div>/);
  assert.match(out, /id="homeMobileMenu"[\s\S]*<a href="\/services">Services<\/a>/);
  const services = (await import('../../src/views/pages/services')).renderServices(seedContent);
  assert.match(services, /<a href="\/services" class="active" aria-current="page"><svg class="nav-link-icon"[\s\S]*?<\/svg><span class="nav-link-label">Services<\/span><\/a>/);
});

test('packages page: short cards only (no chips, tags, pricing label or WhatsApp button)', async () => {
  const out = (await views()).renderPackages(seedContent);
  const cards = out.match(/<article class="package-editorial-card"[\s\S]*?<\/article>/g) ?? [];
  assert.equal(cards.length, seedContent.packages.filter((p) => p.is_published).length);
  const card = cards[0] ?? '';
  for (const gone of ['inc-chip', 'package-inclusions', 'package-price-note', 'fa-whatsapp', 'Book via WhatsApp', '>Pricing<']) {
    assert.ok(!card.includes(gone), `no ${gone}`);
  }
  assert.equal((card.match(/href="\/packages\/ooty-getaway"/g) ?? []).length, 3, 'image, name and View Details');
  assert.match(card, /<span class="package-category-badge">Hill Station<\/span>/);
  assert.match(card, /<span class="package-duration-badge">/);
  assert.equal((card.match(/<li><i /g) ?? []).length, 2, 'two meta items');
  assert.match(card, /Up to 20 Travelers/);
  assert.match(card, /<p class="pk-card-price">Contact for pricing \(Custom\)<\/p>/);
  assert.match(card, /data-enquire-service="South India Tour Package"[^>]*data-enquire-item="Ooty Getaway">Enquire<\/button>/);
  assert.match(card, /srcset="/);
});

test('price: a starting amount wins, otherwise the price text, otherwise "Contact for pricing"', async () => {
  const { packagePrice } = await views();
  assert.equal(packagePrice({ ...ooty(), price_amount: 12500 }), 'From ₹12,500');
  assert.equal(packagePrice({ ...ooty(), price_amount: null, price_text: '' }), 'Contact for pricing');
});

test('detail page: one h1, breadcrumb, summary, sections from the data, SEO tags, Packages active', async () => {
  const { renderPackageDetail, findPackage } = await detail();
  const p = findPackage(seedContent, 'ooty-getaway') as Package;
  const out = renderPackageDetail(seedContent, p);
  assert.equal((out.match(/<h1[\s>]/g) ?? []).length, 1);
  assert.match(out, /<h1 class="pkd-title">Ooty Getaway<\/h1>/);
  assert.match(out, /<a href="\/packages">Packages<\/a>[\s\S]*<span class="bc-current">Ooty Getaway<\/span>/);
  assert.match(out, /<a href="\/packages" class="active" aria-current="page"><svg class="nav-link-icon"[\s\S]*?<\/svg><span class="nav-link-label">Packages<\/span><\/a>/);
  assert.match(out, /<link rel="canonical" href="[^"]*\/packages\/ooty-getaway">/);
  assert.match(out, /<meta property="og:title" content="Ooty Getaway">/);
  assert.match(out, /<dt>Group size<\/dt><dd>Up to 20 Travelers<\/dd>/);
  assert.match(out, /<h3>Included<\/h3>[\s\S]*Hotel[\s\S]*<h3>Not included<\/h3>[\s\S]*Boat/);
  assert.ok(!out.includes('Itinerary'), 'no itinerary without data');
  assert.ok(!out.includes('pkd-thumbs'), 'no thumbnails for one image');
  // WhatsApp: plain text from settings' number
  const wa = /href="(https:\/\/wa\.me\/[^"]+)"/.exec(out.slice(out.indexOf('pkd-summary')))?.[1] ?? '';
  assert.equal(
    new URL(wa.replace(/&amp;/g, '&')).searchParams.get('text'),
    'Hi Kumaran Elite Travels, I am interested in the Ooty Getaway package (2 Days / 1 Night). Please share the details.',
  );
  // More packages: up to 3, never the current one
  const more = out.slice(out.indexOf('pkd-more-grid'));
  assert.equal((more.match(/<article class="package-editorial-card"/g) ?? []).length, 3);
  assert.ok(!more.includes('href="/packages/ooty-getaway"'));
});

test('detail page: thumbnails and itinerary appear only when the data has them', async () => {
  const { renderPackageDetail, findPackage } = await detail();
  const c = withPackage({
    gallery: ['/assets/kodaikanal.jpg'],
    itinerary: [{ day: 1, title: 'Arrive in Ooty', description: 'Check in and rest.' }],
    description: 'First paragraph.\n\nSecond paragraph.',
  });
  const out = renderPackageDetail(c, findPackage(c, 'ooty-getaway') as Package);
  assert.equal((out.match(/class="pkd-thumb"/g) ?? []).length, 2);
  assert.match(out, /<h2 class="pkd-h2">Itinerary<\/h2>[\s\S]*Day 1[\s\S]*Arrive in Ooty/);
  assert.match(out, /<p>First paragraph\.<\/p>\s*<p>Second paragraph\.<\/p>/);
});

test('unknown or unpublished slugs are not found', async () => {
  const { findPackage } = await detail();
  assert.equal(findPackage(seedContent, 'no-such-package'), undefined);
  assert.equal(findPackage(withPackage({ is_published: false }), 'ooty-getaway'), undefined);
});
