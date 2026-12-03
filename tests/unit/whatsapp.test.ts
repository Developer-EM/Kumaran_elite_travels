import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBookingMessage, normalizeWhatsAppNumber, waLink } from '../../src/lib/whatsapp';

test('number comes from settings and is normalised to digits', () => {
  assert.equal(normalizeWhatsAppNumber('+91 89402-62025'), '918940262025');
  assert.equal(waLink('+91 89402 62025'), 'https://wa.me/918940262025');
});

test('a missing number fails loudly instead of producing a broken link', () => {
  assert.throws(() => waLink(''), /not configured/);
  assert.throws(() => waLink('abc'), /not configured/);
});

test('message text is URL-encoded (spaces, newlines, &, #, emoji, Tamil)', () => {
  const url = waLink('918940262025', 'Hi & hello #1\nநன்றி 🙏');
  const text = new URL(url).searchParams.get('text');
  assert.equal(text, 'Hi & hello #1\nநன்றி 🙏');
  assert.ok(!url.includes(' '), 'no raw spaces');
  assert.ok(url.includes('%26'), '& encoded');
  assert.ok(url.includes('%23'), '# encoded');
});

test('blank message produces a plain chat link', () => {
  assert.equal(waLink('918940262025', '   '), 'https://wa.me/918940262025');
});

test('booking message includes filled fields and omits empty ones', () => {
  const msg = buildBookingMessage({
    name: 'Rajesh Kumar',
    phone: '+91 98765 43210',
    service: 'Airport Transfer',
    item: '',
    travelDate: '2027-01-20',
    passengers: 4,
    notes: '   ',
  });
  assert.match(msg, /\*Name:\* Rajesh Kumar/);
  assert.match(msg, /\*Travel Date:\* 2027-01-20/);
  assert.match(msg, /\*Passengers:\* 4/);
  assert.doesNotMatch(msg, /Package \/ Vehicle/);
  assert.doesNotMatch(msg, /Notes/);
  assert.doesNotMatch(msg, /Email/);
});
