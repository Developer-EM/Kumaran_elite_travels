import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENQUIRY_SERVICES, findService, normalizeIndianPhone, parseEnquiry, todayInIndia, TRIP_FIELDS } from '../../src/lib/enquiry';
import { enquiryDetailRows, routeOf, travellersOf, type EnquiryRow } from '../../src/lib/admin/enquiries';
import { seedContent } from '../../src/content/seed-data';

const TODAY = '2026-12-07';
const base = { name: 'Rajesh Kumar', phone: '98765 43210' };

// ---------------------------------------------------------------------------------------------
test('phone: 10 digits with optional +91 / 91 / 0; anything else is refused', () => {
  for (const ok of ['9876543210', '+91 98765 43210', '91-98765-43210', '098765 43210', '(+91) 98765.43210']) {
    assert.equal(normalizeIndianPhone(ok), '+91 98765 43210', ok);
  }
  for (const bad of ['', '98765', '987654321', '98765432101', '+44 98765 43210', 'call me', '+91 98765 4321x']) {
    assert.equal(normalizeIndianPhone(bad), null, bad);
  }
});

test('todayInIndia uses India time, not UTC', () => {
  assert.equal(todayInIndia(new Date('2026-12-06T20:00:00Z')), '2026-12-07'); // 01:30 IST
  assert.equal(todayInIndia(new Date('2026-12-07T10:00:00Z')), '2026-12-07');
});

test('services: one list; older button names still find their service', () => {
  assert.equal(new Set(ENQUIRY_SERVICES.map((s) => s.name)).size, ENQUIRY_SERVICES.length);
  assert.equal(findService('Outstation Trip')?.name, 'Round Trip / Outstation');
  assert.equal(findService('south india tour package')?.name, 'Tour Package');
  assert.equal(findService('Tourist Bus Booking')?.name, 'Tourist Bus / Tempo Traveller');
  assert.equal(findService('Nope'), undefined);
});

// ---------------------------------------------------------------------------------------------
test('always required: name, phone, service', () => {
  const { data, errors } = parseEnquiry({}, TODAY);
  assert.equal(data, null);
  assert.ok(errors.name && errors.phone && errors.service);
  assert.ok(parseEnquiry({ ...base, phone: '12345', service: 'Tour Package' }, TODAY).errors.phone);
});

test('airport transfer: pickup, drop and date required; flight number optional; time checked', () => {
  const r = parseEnquiry({ ...base, service: 'Airport Transfer' }, TODAY);
  assert.deepEqual(Object.keys(r.errors).sort(), ['drop', 'pickup', 'travel_date']);
  const ok = parseEnquiry(
    { ...base, service: 'Airport Transfer', pickup: 'Trichy Airport', drop: 'Srirangam', travel_date: '2026-12-10', travel_time: '06:30', passengers: '3', vehicle: 'Executive Sedan (4 seater)', flight_number: '6e 7134' },
    TODAY,
  );
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data?.phone, '+91 98765 43210');
  assert.equal(ok.data?.flight_number, '6E 7134');
  assert.equal(ok.data?.passengers, 3);
  assert.ok(parseEnquiry({ ...base, service: 'Airport Transfer', pickup: 'A1', drop: 'B1', travel_date: '2026-12-10', travel_time: '25:00' }, TODAY).errors.travel_time);
});

test('dates: not in the past; return on or after travel; real calendar dates only', () => {
  const trip = { ...base, service: 'Round Trip / Outstation', pickup: 'Trichy', drop: 'Ooty' };
  assert.ok(parseEnquiry({ ...trip, travel_date: '2026-12-06' }, TODAY).errors.travel_date);
  assert.ok(parseEnquiry({ ...trip, travel_date: '2026-02-30' }, TODAY).errors.travel_date);
  assert.ok(parseEnquiry({ ...trip, travel_date: '2026-12-10', return_date: '2026-12-09' }, TODAY).errors.return_date);
  const ok = parseEnquiry({ ...trip, travel_date: '2026-12-07', return_date: '2026-12-12' }, TODAY);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data?.return_date, '2026-12-12');
});

test('fields a service does not ask for are dropped, never required', () => {
  // Local sightseeing: no drop, no return date, no flight number.
  const r = parseEnquiry(
    { ...base, service: 'Local Sightseeing', pickup: 'Trichy', travel_date: '2026-12-08', drop: 'X', return_date: '2026-12-01', flight_number: '!!' },
    TODAY,
  );
  assert.deepEqual(r.errors, {});
  assert.equal(r.data?.drop, null);
  assert.equal(r.data?.return_date, null);
  assert.equal(r.data?.flight_number, null);
  assert.ok(!(TRIP_FIELDS.drop.show as readonly string[]).includes('local'));
});

test('tour package / temple tour: destination and date required; adults and children counted', () => {
  assert.deepEqual(Object.keys(parseEnquiry({ ...base, service: 'Temple Tour' }, TODAY).errors).sort(), ['destination', 'travel_date']);
  const ok = parseEnquiry({ ...base, service: 'South India Tour Package', destination: 'Ooty Getaway', travel_date: '2026-12-20', days: '4', adults: '2', children: '1', vehicle: 'Any vehicle' }, TODAY);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data?.service, 'Tour Package');
  assert.equal(ok.data?.vehicle, null, '"Any" is not stored as a preference');
  assert.deepEqual([ok.data?.days, ok.data?.adults, ok.data?.children, ok.data?.passengers], [4, 2, 1, null]);
  assert.ok(parseEnquiry({ ...base, service: 'Tour Package', destination: 'Ooty', travel_date: '2026-12-20', adults: '0' }, TODAY).errors.adults);
});

test('tourist bus / tempo traveller: pickup, drop and date required; return date and passengers kept', () => {
  assert.deepEqual(Object.keys(parseEnquiry({ ...base, service: 'Tourist Bus / Tempo Traveller' }, TODAY).errors).sort(), ['drop', 'pickup', 'travel_date']);
  const ok = parseEnquiry({ ...base, service: 'Tourist Bus Booking', pickup: 'Trichy', drop: 'Rameswaram', travel_date: '2026-12-20', return_date: '2026-12-22', passengers: '14', vehicle: 'Tourist Bus' }, TODAY);
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data?.passengers, 14);
  assert.equal(ok.data?.vehicle, null, 'no vehicle field for group trips');
});

test('text is trimmed, cut to length and stripped of control characters; contact method defaults to WhatsApp', () => {
  const r = parseEnquiry({ ...base, name: '  Ravi\u0000  <b>K</b> ', service: 'One Way Taxi', pickup: 'Trichy', drop: 'Madurai', travel_date: TODAY, message: 'x'.repeat(5000), contact_method: 'Fax' }, TODAY);
  assert.equal(r.data?.name, 'Ravi <b>K</b>', 'kept as text; every view escapes it');
  assert.equal(r.data?.message?.length, 1000);
  assert.equal(r.data?.contact_method, 'WhatsApp');
  assert.equal(parseEnquiry({ ...base, service: 'One Way Taxi', pickup: 'Trichy', drop: 'Madurai', travel_date: TODAY, contact_method: 'Call' }, TODAY).data?.contact_method, 'Call');
});

// ---------------------------------------------------------------------------------------------
test('popup markup: services with kinds, fleet and destinations from content, hidden trip fields', async () => {
  const { renderEnquiryModal, withEnquiryContent } = await import('../../src/views/enquiry');
  const out = withEnquiryContent(seedContent, () => renderEnquiryModal(seedContent.contact).value);
  for (const s of ENQUIRY_SERVICES) assert.ok(out.includes(`<option value="${s.name.replace(/&/g, '&amp;')}" data-kind="${s.kind}"`), s.name);
  assert.match(out, /<option value="Any vehicle" selected>Any<\/option>/);
  assert.match(out, /<option value="Toyota Innova Hycross \(8 seater\)">/);
  assert.match(out, /<option value="Tourist Bus">/);
  assert.ok(!out.includes('datalist'), 'no datalist');
  assert.match(
    out,
    /<select id="eq-destination" name="destination"[^>]*>\s*<option value="">[^<]*<\/option>\s*<optgroup label="Packages">[\s\S]*<option value="Ooty Getaway">Ooty Getaway<\/option>[\s\S]*<\/optgroup>\s*<optgroup label="Destinations">[\s\S]*<option value="Kodaikanal">Kodaikanal<\/option>[\s\S]*<\/optgroup>\s*<option value="Other \/ not sure">Other \/ not sure<\/option>\s*<\/select>/,
  );
  assert.match(out, /<div class="eq-other" id="eqDestinationOther" hidden>[\s\S]*placeholder="Type your destination"/);
  assert.match(out, /<input type="tel" id="eq-phone" name="phone" required inputmode="numeric" autocomplete="tel"/);
  assert.match(out, /class="eq-field eq-f-drop" data-show="airport oneway roundtrip taxi group" data-required-for="airport oneway roundtrip taxi group" hidden/);
  assert.match(out, /role="dialog" aria-modal="true" aria-labelledby="eqTitle"/);
  assert.match(out, /id="eqStatus" role="status" aria-live="polite"/);
  assert.match(out, /<input type="text" id="eq-website" name="website" tabindex="-1" autocomplete="off">/);
  // Every control has a label and an error box it points at.
  for (const id of [...out.matchAll(/aria-describedby="([\w-]+)-error"/g)].map((m) => m[1])) {
    assert.ok(out.includes(`<label for="${id}"`), `label for ${id}`);
    assert.ok(out.includes(`id="${id}-error"`), `error box for ${id}`);
  }
  // Without content (tests rendering a page directly) the lists still work.
  assert.match(renderEnquiryModal(seedContent.contact).value, /<option value="Tourist Bus">/);
});

test('cards pass the package / place to the popup', async () => {
  const packages = (await import('../../src/views/pages/packages')).renderPackages(seedContent);
  assert.match(packages, /data-enquire-service="South India Tour Package" data-enquire-msg="[^"]*" data-enquire-item="Ooty Getaway"/);
  const places = (await import('../../src/views/pages/destinations')).renderDestinations(seedContent);
  assert.match(places, /data-enquire-item="Ooty"/);
});

// ---------------------------------------------------------------------------------------------
const row = (over: Partial<EnquiryRow>): EnquiryRow => ({
  id: '00000000-0000-0000-0000-000000000001',
  created_at: '2026-12-07T10:35:00Z',
  source: 'enquiry',
  name: 'Ravi',
  phone: '+91 98765 43210',
  email: null,
  service: null,
  item: null,
  travel_date: null,
  passengers: null,
  message: null,
  details: {},
  ...over,
});

test('admin: new fields listed in order; old enquiries (no details) still display', () => {
  const r = row({
    service: 'Airport Transfer',
    travel_date: '2026-12-10',
    passengers: 3,
    details: { kind: 'airport', pickup: 'Trichy Airport', drop: 'Srirangam', travel_time: '06:30', vehicle: 'Sedan', flight_number: '6E 7134', contact_method: 'Call', ip_hash: 'abc', page: '/about' },
  });
  const rows = enquiryDetailRows(r);
  const labels = rows.map(([l]) => l);
  assert.deepEqual(labels, ['Received', 'From', 'Name', 'Phone', 'Preferred contact', 'Service', 'Pickup location', 'Drop location', 'Travel date', 'Pickup time', 'Travellers', 'Vehicle preference', 'Flight number', 'Sent from page']);
  assert.ok(!rows.some(([, v]) => v === 'abc'), 'IP hash never shown');
  assert.equal(rows.find(([l]) => l === 'Received')?.[1], '7 Dec 2026, 4:05 pm');
  assert.equal(rows.find(([l]) => l === 'Travel date')?.[1], '10 Dec 2026');
  assert.equal(routeOf(r), 'Trichy Airport → Srirangam');

  const old = row({ source: 'contact', details: null as unknown as Record<string, unknown>, message: 'Hello', email: 'a@b.c' });
  assert.deepEqual(enquiryDetailRows(old).map(([l]) => l), ['Received', 'From', 'Name', 'Phone', 'Email', 'Message']);
  assert.equal(routeOf(old), '');

  assert.equal(travellersOf(row({ details: { adults: 2, children: 1 } })), '2 adults, 1 child');
  assert.equal(travellersOf(row({ passengers: 5 })), '5');
  assert.equal(routeOf(row({ item: 'Ooty Getaway' })), 'Ooty Getaway');
});
