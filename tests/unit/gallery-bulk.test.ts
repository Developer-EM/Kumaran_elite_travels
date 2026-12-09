import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BULK_MAX_FILES, parseBulkItem, rejectReason, sanitizeText, titleFromFilename } from '../../src/lib/gallery-bulk';

const f = (name: string, size = 1000, type = 'image/jpeg') => ({ name, size, type });

test('bulk: titles from file names', () => {
  assert.equal(titleFromFilename('ooty-lake_sunset.JPG'), 'Ooty lake sunset');
  assert.equal(titleFromFilename('  __madurai--temple__.webp'), 'Madurai temple');
  assert.equal(titleFromFilename('IMG_2024.png'), 'IMG 2024');
  assert.equal(titleFromFilename('.jpg'), '');
});

test('bulk: rejected files — type, size, duplicate name, batch limit', () => {
  const none = new Set<string>();
  assert.equal(rejectReason(f('a.jpg'), none, 0), null);
  assert.equal(rejectReason(f('a.avif', 10, 'image/avif'), none, 0), null);
  assert.match(rejectReason(f('a.gif', 10, 'image/gif'), none, 0)!, /Not a JPEG/);
  assert.match(rejectReason(f('notes.txt', 10, 'text/plain'), none, 0)!, /Not a JPEG/);
  assert.equal(rejectReason(f('no-type.webp', 10, ''), none, 0), null);
  assert.match(rejectReason(f('big.jpg', 5 * 1024 * 1024 + 1), none, 0)!, /Larger than 5 MB/);
  assert.equal(rejectReason(f('exact.jpg', 5 * 1024 * 1024), none, 0), null);
  assert.match(rejectReason(f('A.JPG'), new Set(['a.jpg']), 1)!, /already in the list/);
  assert.match(rejectReason(f('z.jpg'), none, BULK_MAX_FILES)!, /limit of 20/);
});

test('bulk: server validation of an item', () => {
  const prefix = 'https://x.supabase.co/storage/v1/object/public/media/uploads/';
  const ok = { image: `${prefix}2026-12-09-abc12345.jpg`, title: '  Ooty <b>lake</b>\n ', category: 'Hills', sort_order: 110, is_published: false, show_in_home_carousel: true };
  const r = parseBulkItem(ok, prefix);
  assert.deepEqual(r.data, { ...ok, title: 'Ooty b lake /b', category: 'Hills' });
  assert.equal(parseBulkItem({ ...ok, image: 'https://evil.example/x.jpg' }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, image: `${prefix}../secret.jpg` }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, sort_order: '10' }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, sort_order: 1.5 }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, sort_order: -1 }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, is_published: 'true' }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, show_in_home_carousel: 1 }, prefix).data, null);
  assert.equal(parseBulkItem({ ...ok, title: 5 }, prefix).data, null);
  assert.equal(sanitizeText('a'.repeat(300), 120).length, 120);
});
