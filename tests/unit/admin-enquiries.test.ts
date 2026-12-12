import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { intlPhoneDigits, isEnquiryId, parseDeleteIds, receivedParts, whatsappLink } from '../../src/lib/admin/enquiries';

test('parseDeleteIds: 1 to 100 uuids, duplicates dropped', () => {
  const id = randomUUID();
  assert.deepEqual(parseDeleteIds({ ids: [id, id.toUpperCase()] }), { ids: [id] });
  assert.ok('error' in parseDeleteIds({ ids: [] }));
  assert.ok('error' in parseDeleteIds({}));
  assert.ok('error' in parseDeleteIds([id]));
  assert.ok('error' in parseDeleteIds({ ids: [id, 'x'] }));
  assert.ok('error' in parseDeleteIds({ ids: [id, 5] }));
  assert.equal((parseDeleteIds({ ids: Array.from({ length: 100 }, () => randomUUID()) }) as { ids: string[] }).ids.length, 100);
  assert.match((parseDeleteIds({ ids: Array.from({ length: 101 }, () => randomUUID()) }) as { error: string }).error, /100/);
});

test('isEnquiryId', () => {
  assert.ok(isEnquiryId(randomUUID()));
  assert.ok(!isEnquiryId('1; drop table enquiries'));
  assert.ok(!isEnquiryId(42));
});

test('intlPhoneDigits and whatsappLink use the international number', () => {
  assert.equal(intlPhoneDigits('+91 86677 95510'), '918667795510');
  assert.equal(intlPhoneDigits('8667795510'), '918667795510');
  assert.equal(intlPhoneDigits('08667795510'), '918667795510');
  const link = whatsappLink({ name: 'Priya', phone: '+91 86677 95510', service: 'Airport Transfer' });
  assert.ok(link.startsWith('https://wa.me/918667795510?text='));
  assert.equal(decodeURIComponent(link.split('text=')[1]), 'Hello Priya, this is Kumaran Elite Travels about your Airport Transfer enquiry.');
});

test('receivedParts: India date and time apart', () => {
  const { date, time } = receivedParts('2026-12-07T10:35:00Z');
  assert.equal(date, '7 Dec 2026');
  assert.match(time, /^4:05\s?pm$/i);
});
