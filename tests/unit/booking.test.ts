import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_FIELDS, ENQUIRY_SERVICES, parseEnquiry } from '../../src/lib/enquiry';
import { BOOKING_SERVICE_KEYS, keysFor, serviceFromKey } from '../../src/lib/booking';
import { renderBooking } from '../../src/views/pages/booking';
import { withEnquiryContent } from '../../src/views/enquiry';
import { seedContent } from '../../src/content/seed-data';

const TODAY = '2026-12-12';
const valid = {
  name: 'Rajesh Kumar',
  phone: '+91 98765 43210',
  service: 'Airport Transfer',
  pickup: 'Trichy Airport',
  drop: 'Srirangam',
  travel_date: '2026-12-20',
  travel_time: '06:30',
  passengers: '3',
  vehicle: 'Toyota Innova Hycross (7 seater)',
  message: 'Two suitcases',
};
const book = (input: Record<string, unknown>) => parseEnquiry(input, TODAY, BOOKING_FIELDS);

// ---------------------------------------------------------------------------------------------
test('service keys: every key the site links to, and every key names a real service', () => {
  for (const [key, name] of Object.entries(BOOKING_SERVICE_KEYS)) {
    assert.ok(ENQUIRY_SERVICES.some((s) => s.name === name), `${key} → ${name}`);
  }
  assert.equal(serviceFromKey('airport')?.name, 'Airport Transfer');
  assert.equal(serviceFromKey('oneway')?.name, 'One Way Taxi');
  assert.equal(serviceFromKey('outstation')?.name, 'Round Trip / Outstation');
  assert.equal(serviceFromKey('  AIRPORT ')?.name, 'Airport Transfer');
  assert.equal(serviceFromKey('hotel')?.name, 'Hotel Assistance');
  // Service names and older names work too.
  assert.equal(serviceFromKey('Outstation Trips')?.name, 'Round Trip / Outstation');
  // Unknown or missing: no service, never an error.
  assert.equal(serviceFromKey('helicopter'), undefined);
  assert.equal(serviceFromKey(''), undefined);
  assert.equal(serviceFromKey(null), undefined);
  assert.deepEqual(keysFor('Round Trip / Outstation'), ['outstation', 'roundtrip']);
});

// ---------------------------------------------------------------------------------------------
test('booking: a complete airport booking is accepted, phone normalised', () => {
  const { data, errors } = book(valid);
  assert.deepEqual(errors, {});
  assert.equal(data?.service, 'Airport Transfer');
  assert.equal(data?.phone, '+91 98765 43210');
  assert.equal(data?.drop, 'Srirangam');
  assert.equal(data?.travel_time, '06:30');
  assert.equal(data?.passengers, 3);
  assert.equal(data?.vehicle, 'Toyota Innova Hycross (7 seater)');
  assert.equal(data?.flight_number, null, 'not a Booking page field');
});

test('booking: name, phone, service, pickup, drop and date are required', () => {
  const { data, errors } = book({ service: 'One Way Taxi' });
  assert.equal(data, null);
  for (const f of ['name', 'phone', 'pickup', 'drop', 'travel_date'] as const) assert.ok(errors[f], f);
  assert.ok(book({}).errors.service);
});

test('booking: Indian mobile numbers only (10 digits, optional +91)', () => {
  for (const ok of ['9876543210', '+919876543210', '+91 98765 43210']) assert.equal(book({ ...valid, phone: ok }).errors.phone, undefined, ok);
  for (const bad of ['98765', '+44 7700 900123', '98765432101']) assert.ok(book({ ...valid, phone: bad }).errors.phone, bad);
});

test('booking: a past travel date is rejected; today is accepted', () => {
  assert.match(book({ ...valid, travel_date: '2026-12-11' }).errors.travel_date ?? '', /past/);
  assert.equal(book({ ...valid, travel_date: TODAY }).errors.travel_date, undefined);
});

test('booking: no drop location for local sightseeing, tours and hotel assistance', () => {
  for (const service of ['Local Sightseeing', 'Temple Tour', 'Tour Package', 'Hotel Assistance']) {
    const { data, errors } = book({ ...valid, service, drop: '' });
    assert.deepEqual(errors, {}, service);
    assert.equal(data?.drop, null, `${service}: a sent drop is not stored`);
  }
  // Pickup, date, time, passengers and vehicle stay for every service.
  const tour = book({ ...valid, service: 'Tour Package' }).data;
  assert.equal(tour?.pickup, 'Trichy Airport');
  assert.equal(tour?.passengers, 3);
});

test('booking: optional fields; "No preference" stores no vehicle', () => {
  const { data, errors } = book({ ...valid, travel_time: '', passengers: '', vehicle: '', message: '' });
  assert.deepEqual(errors, {});
  assert.equal(data?.travel_time, null);
  assert.equal(data?.passengers, null);
  assert.equal(data?.vehicle, null);
  assert.equal(data?.message, null);
  assert.ok(book({ ...valid, passengers: '0' }).errors.passengers);
  assert.ok(book({ ...valid, travel_time: '25:00' }).errors.travel_time);
});

test('booking: text is cleaned (control characters, length) before it is stored', () => {
  const { data } = book({ ...valid, name: 'Raj\u0000esh   <b>Kumar</b>', message: 'x'.repeat(5000) });
  assert.equal(data?.name, 'Raj esh <b>Kumar</b>', 'kept as text: escaped wherever it is shown');
  assert.equal(data?.message?.length, 1000);
});

test('popup rules are unchanged when no rules are passed', () => {
  // The popup asks a tour for a destination, not a pickup.
  const { errors } = parseEnquiry({ name: 'Rajesh', phone: '9876543210', service: 'Tour Package', travel_date: '2026-12-20' }, TODAY);
  assert.ok(errors.destination);
  assert.equal(errors.pickup, undefined);
});

// ---------------------------------------------------------------------------------------------
test('page: every field has a label and an error box; options carry their keys; honeypot present', () => {
  const out = withEnquiryContent(seedContent, () => renderBooking(seedContent));
  for (const id of ['bk-service', 'bk-name', 'bk-phone', 'bk-pickup', 'bk-drop', 'bk-date', 'bk-time', 'bk-passengers', 'bk-vehicle', 'bk-message']) {
    assert.match(out, new RegExp(`<label for="${id}"`), `label ${id}`);
    assert.match(out, new RegExp(`id="${id}-error"`), `error ${id}`);
    assert.match(out, new RegExp(`id="${id}"[^>]*aria-describedby="${id}-error"`), `described ${id}`);
  }
  assert.match(out, /<option value="Airport Transfer" data-kind="airport" data-keys="airport"[ >]/);
  assert.match(out, /<option value="Round Trip \/ Outstation" data-kind="roundtrip" data-keys="outstation roundtrip"[ >]/);
  assert.match(out, /<option value="" selected>No preference<\/option>/);
  // Vehicles come from the fleet (published only), without the popup's fixed extras.
  const formHtml = out.slice(out.indexOf('id="bookingForm"'), out.indexOf('</form>', out.indexOf('id="bookingForm"')));
  for (const v of seedContent.vehicles.filter((x) => x.is_published !== false)) assert.ok(formHtml.includes(`>${v.name}`), v.name);
  assert.doesNotMatch(formHtml, />Tourist Bus<\/option>/);
  assert.match(formHtml, /id="bk-website" name="website" tabindex="-1"/);
  assert.match(out, /<h1 class="about-banner-title">Book <span class="gold-accent">Your Ride<\/span><\/h1>/);
  assert.match(out, /<link rel="canonical" href="[^"]*\/booking">/);
  assert.match(out, /<script src="\/js\/booking\.js[^"]*" defer>/);
});

// ---------------------------------------------------------------------------------------------
test('canonical origin: a localhost NEXT_PUBLIC_SITE_URL is ignored on Vercel', async () => {
  const { siteUrl, absoluteUrl } = await import('../../src/lib/site');
  const saved = { url: process.env.NEXT_PUBLIC_SITE_URL, vercel: process.env.VERCEL };
  try {
    process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
    process.env.VERCEL = '1';
    assert.equal(absoluteUrl('/booking'), 'https://kumaranelitetravels.in/booking');
    delete process.env.VERCEL;
    assert.equal(siteUrl(), 'http://localhost:3000', 'local development keeps its own origin');
    process.env.VERCEL = '1';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://www.example.in/';
    assert.equal(siteUrl(), 'https://www.example.in', 'a real domain is used as set');
    process.env.NEXT_PUBLIC_SITE_URL = '';
    assert.equal(siteUrl(), 'https://kumaranelitetravels.in');
  } finally {
    if (saved.url === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = saved.url;
    if (saved.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = saved.vercel;
  }
});

test('page: the WhatsApp number comes from Contact settings', () => {
  const changed = { ...seedContent, contact: { ...seedContent.contact, whatsapp_number: '+91 90000 11111' } };
  const out = withEnquiryContent(changed, () => renderBooking(changed));
  assert.match(out, /<body [^>]*data-whatsapp="\+91 90000 11111"/, 'booking.js reads body[data-whatsapp]');
  assert.match(out, /https:\/\/wa\.me\/919000011111\?text=/, 'the call/WhatsApp band too');
});
