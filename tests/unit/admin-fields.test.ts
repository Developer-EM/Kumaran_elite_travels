import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFields, istInputToIso, isoToIstInput, parseForm, toFormValues, type Field } from '../../src/lib/admin/fields';
import { detectImageType, isMediaPath } from '../../src/lib/admin/media';
import { clientIp } from '../../src/lib/admin/throttle-rules';
import { ABOUT_PAGE_FIELDS, COLLECTIONS, CONTACT_INFO_FIELDS } from '../../src/lib/admin/schema';
import { aboutPage, contactInfo, packages, places, services, vehicles, gallery, testimonials } from '../../src/content/seed-data';

/** FormData-like object from the values the form would render. */
function formFrom(values: Record<string, string | boolean>) {
  const map = new Map<string, string[]>();
  for (const [k, v] of Object.entries(values)) {
    if (v === false) continue;
    if (v === true) map.set(k, ['on']);
    else map.set(k, [v]);
  }
  return {
    get: (k: string) => map.get(k)?.[0] ?? null,
    getAll: (k: string) => map.get(k) ?? [],
    set: (k: string, v: string) => map.set(k, [v]),
    setAll: (k: string, v: string[]) => map.set(k, v),
  };
}
/** "tags" fields are submitted as several checkbox values. */
function submit(fields: Field[], record: unknown) {
  const values = toFormValues(fields, record);
  const form = formFrom(values);
  for (const f of fields)
    if (f.kind === 'tags') {
      // Browsers submit ticked checkboxes in option order; the hidden field carries the stored order.
      form.getAll(f.name).splice(0, 1, ...f.options.map((o) => o.value).filter((v) => String(values[f.name]).split('\n').includes(v)));
      form.set(`${f.name}.order`, String(values[f.name]));
    }
  // Lists, photos and rows: the browser sends one field per item (per column for rows).
  for (const f of fields) {
    if (f.kind === 'list' || f.kind === 'images') form.setAll(f.name, JSON.parse(String(values[f.name])));
    if (f.kind === 'rows') {
      const items = JSON.parse(String(values[f.name])) as Record<string, string>[];
      for (const k of f.keys) form.setAll(`${f.name}.${k.key}`, items.map((it) => it[k.key] ?? ''));
    }
  }
  return form;
}

const pick = (obj: Record<string, unknown>, fields: Field[]) =>
  Object.fromEntries(fields.filter((f) => f.kind !== 'section').map((f) => [f.name.split('.')[0], obj[f.name.split('.')[0]]]));

test('every seeded record survives a render → submit → parse round trip unchanged', () => {
  const data: Record<string, unknown[]> = { vehicles, packages, services, destinations: places, gallery, testimonials };
  for (const def of COLLECTIONS) {
    for (const row of data[def.key] as Record<string, unknown>[]) {
      const { data: parsed, errors } = parseForm(def.fields, submit(def.fields, row));
      assert.deepEqual(errors, {}, `${def.key}/${row.slug ?? row.title}: ${JSON.stringify(errors)}`);
      const expected = pick(row, def.fields);
      assert.deepEqual(parsed, JSON.parse(JSON.stringify(expected)), `${def.key}/${row.slug ?? row.title}`);
    }
  }
});

test('singleton and page documents round-trip unchanged', () => {
  for (const [fields, record] of [
    [CONTACT_INFO_FIELDS, contactInfo],
  ] as const) {
    const { data, errors } = parseForm(fields, submit(fields, record));
    assert.deepEqual(errors, {});
    assert.deepEqual(applyFields(record, fields, data), JSON.parse(JSON.stringify(record)));
  }
  const { data, errors } = parseForm(ABOUT_PAGE_FIELDS, submit(ABOUT_PAGE_FIELDS, aboutPage));
  assert.deepEqual(errors, {});
  assert.deepEqual(applyFields(aboutPage, ABOUT_PAGE_FIELDS, data), JSON.parse(JSON.stringify(aboutPage)));
});

test('new items: an untouched form reports every required field; filled in, it validates', () => {
  for (const def of COLLECTIONS) {
    const values = toFormValues(def.fields, def.defaults);
    for (const f of def.fields) if (f.kind === 'tags' || f.kind === 'list' || f.kind === 'images' || f.kind === 'rows') delete values[f.name];
    const required = def.fields.filter((f) => f.kind !== 'section' && f.required).map((f) => f.name!);
    const untouched = parseForm(def.fields, formFrom(values)).errors;
    // A required field may start with a sensible default (e.g. a 5-star rating).
    for (const name of Object.keys(untouched)) assert.ok(required.includes(name), `${def.key}: unexpected error on ${name}`);
    const form = formFrom(values);
    for (const f of def.fields) {
      if (f.kind === 'section' || !f.required) continue;
      if (f.kind === 'text' || f.kind === 'textarea') form.set(f.name, f.name === 'slug' ? 'new-item' : 'New item');
      if (f.kind === 'image') form.set(f.name, '/assets/ooty.jpg');
      if (f.kind === 'number') form.set(f.name, '5');
      if (f.kind === 'select') form.set(f.name, f.options[0].value);
      if (f.kind === 'tags') form.setAll(f.name, [f.options[0].value]);
    }
    assert.deepEqual(parseForm(def.fields, form).errors, {}, def.key);
  }
});

test('applyFields keeps keys the form does not edit', () => {
  const fields: Field[] = [{ kind: 'text', name: 'hero.title', label: 'T' }];
  assert.deepEqual(applyFields({ hero: { title: 'a', other: 1 }, keep: true }, fields, { hero: { title: 'b' } }), { hero: { title: 'b', other: 1 }, keep: true });
});

test('validation: plain-English messages for required, pattern, numbers, selects', () => {
  const fields: Field[] = [
    { kind: 'text', name: 'title', label: 'Title', required: true, requiredMessage: 'Please add a title' },
    { kind: 'text', name: 'code', label: 'Code', pattern: '^[a-z]+$', patternMessage: 'Lowercase letters only.' },
    { kind: 'image', name: 'image', label: 'Photo', required: true, requiredMessage: 'Please add a photo' },
    { kind: 'select', name: 'category', label: 'Category', required: true, requiredMessage: 'Please choose a category', options: [{ value: 'a', label: 'A' }] },
    { kind: 'select', name: 'other', label: 'Other', options: [{ value: 'a', label: 'A' }] },
    { kind: 'number', name: 'price', label: 'Price', nullable: true },
    { kind: 'number', name: 'seats', label: 'Seats', integer: true, required: true, requiredMessage: 'Please add the number of seats' },
    { kind: 'text', name: 'plain', label: 'Plain', required: true },
  ];
  const { errors } = parseForm(fields, formFrom({ title: ' ', code: 'Bad Code', image: '', category: '', other: 'nope', price: 'abc', seats: '' }));
  assert.equal(errors.title, 'Please add a title');
  assert.equal(errors.code, 'Lowercase letters only.');
  assert.equal(errors.image, 'Please add a photo');
  assert.equal(errors.category, 'Please choose a category');
  assert.match(errors.other, /choose one of the options/);
  assert.match(errors.price, /number/);
  assert.equal(errors.seats, 'Please add the number of seats');
  assert.equal(errors.plain, 'Please fill in this field.');
  assert.match(parseForm(fields, formFrom({ seats: '1.5' })).errors.seats, /whole number/);
});

test('select keepCurrent: an edited record keeps a value that is not one of the options', () => {
  const f: Field[] = [{ kind: 'select', name: 'type', label: 'Type', required: true, keepCurrent: true, options: [{ value: 'SUV', label: 'SUV' }] }];
  assert.ok(parseForm(f, formFrom({ type: 'Luxury Coach' })).errors.type, 'not an option on a new record');
  assert.deepEqual(parseForm(f, formFrom({ type: 'Luxury Coach' }), { type: 'Luxury Coach' }), { data: { type: 'Luxury Coach' }, errors: {} });
});

test('validation: unsafe URLs are rejected', () => {
  const fields: Field[] = [
    { kind: 'image', name: 'img', label: 'I' },
    { kind: 'url', name: 'link', label: 'L' },
    { kind: 'url', name: 'map', label: 'M', hosts: ['maps.google.com', 'www.google.com'] },
    { kind: 'cta', name: 'cta', label: 'C' },
  ];
  const { errors } = parseForm(fields, formFrom({ img: 'javascript:alert(1)', link: 'data:text/html,x', map: 'https://evil.example/maps', 'cta.label': 'Go', 'cta.href': 'javascript:x' }));
  assert.ok(errors.img && errors.link && errors.map && errors.cta);
  const ok = parseForm(fields, formFrom({ img: '/assets/a.jpg', link: 'https://wa.me/1', map: 'https://maps.google.com/maps?q=x&output=embed', 'cta.label': 'Go', 'cta.href': '/contact' }));
  assert.deepEqual(ok.errors, {});
  assert.deepEqual(ok.data.cta, { label: 'Go', href: '/contact' });
});

test('cta: empty label = no button; enquiry buttons; icon classes only', () => {
  const fields: Field[] = [{ kind: 'cta', name: 'c', label: 'C' }];
  assert.equal(parseForm(fields, formFrom({})).data.c, null);
  assert.deepEqual(parseForm(fields, formFrom({ 'c.label': 'Enquire', 'c.enquire_service': 'Airport Transfer', 'c.enquire_message': 'Hi' })).data.c, {
    label: 'Enquire',
    enquire: { service: 'Airport Transfer', message: 'Hi' },
  });
  assert.ok(parseForm(fields, formFrom({ 'c.label': 'X' })).errors.c, 'needs a link or a service');
  assert.ok(parseForm(fields, formFrom({ 'c.label': 'X', 'c.href': '/', 'c.icon': '"><script>' })).errors.c);
});

test('pipe lists: parse, optional columns, enums, numbers, patterns, extra bars', () => {
  const chips: Field = {
    kind: 'pipe',
    name: 'chips',
    label: 'Chips',
    keys: [
      { key: 'kind', label: 'Type', options: ['yes', 'no', 'custom'] },
      { key: 'text', label: 'Text' },
      { key: 'icon', label: 'Icon', optional: true, pattern: '^[a-z0-9 -]+$' },
    ],
  };
  const r = parseForm([chips], formFrom({ chips: 'yes | Hotel\ncustom | Custom Stay | fas fa-sliders-h\n\n' }));
  assert.deepEqual(r.data.chips, [{ kind: 'yes', text: 'Hotel' }, { kind: 'custom', text: 'Custom Stay', icon: 'fas fa-sliders-h' }]);
  assert.match(parseForm([chips], formFrom({ chips: 'maybe | Hotel' })).errors.chips, /one of yes, no, custom/);
  const phones = CONTACT_INFO_FIELDS.find((f) => f.name === 'phones')!;
  const dial = (display: string, tel: string) => ({ get: () => null, getAll: (k: string) => (k === 'phones.display' ? [display] : k === 'phones.tel' ? [tel] : []) });
  assert.match(parseForm([phones], dial('+91 1', 'javascript:alert(1)')).errors.phones, /number to dial can only have digits/);
  assert.deepEqual(parseForm([phones], dial('+91 89402 62025', '')).data.phones, [{ display: '+91 89402 62025', tel: '+918940262025' }]);
  const it: Field = { kind: 'pipe', name: 'x', label: 'X', keys: [{ key: 'day', label: 'Day', number: true }, { key: 'text', label: 'T' }] };
  assert.deepEqual(parseForm([it], formFrom({ x: '1 | a | b' })).data.x, [{ day: 1, text: 'a | b' }]);
  assert.match(parseForm([it], formFrom({ x: 'one | a' })).errors.x, /number/);
});

test('datetimes are entered and shown in India Standard Time', () => {
  assert.equal(istInputToIso('2026-12-25T09:30'), '2026-12-25T04:00:00.000Z');
  assert.equal(isoToIstInput('2026-12-25T04:00:00.000Z'), '2026-12-25T09:30');
  assert.equal(istInputToIso('garbage'), null);
});

test('upload type is detected from file bytes, not the file name', () => {
  const b = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
  assert.equal(detectImageType(b(0xff, 0xd8, 0xff, 0xe0))?.ext, 'jpg');
  assert.equal(detectImageType(b(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))?.ext, 'png');
  assert.equal(detectImageType(b('RIFF', 0, 0, 0, 0, 'WEBP'))?.ext, 'webp');
  assert.equal(detectImageType(b(0, 0, 0, 0x1c, 'ftypavif'))?.ext, 'avif');
  assert.equal(detectImageType(b('<svg onload=alert(1)>')), null);
  assert.equal(detectImageType(b('GIF89a')), null);
});

test('media paths: only CMS upload paths can be deleted', () => {
  assert.ok(isMediaPath('uploads/2026-12-03-ab12cd34.webp'));
  assert.ok(!isMediaPath('uploads/../secret'));
  assert.ok(!isMediaPath('other/file.png'));
  assert.ok(!isMediaPath('uploads/a/b.png'));
});

test('client IP', () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  assert.equal(clientIp(h({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })), '203.0.113.9');
  assert.equal(clientIp(h({ 'x-real-ip': '198.51.100.2' })), '198.51.100.2');
  assert.equal(clientIp(h({})), 'unknown');
});
