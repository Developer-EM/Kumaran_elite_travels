import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio } from '../../src/lib/hero';
import { TOPBAR_PRESETS, mergeTopBarPhones, parsePhone, parseSiteSettingsInput, topbarColors } from '../../src/lib/site-settings';

test('phone: cleaned display, tel from digits only', () => {
  assert.deepEqual(parsePhone('  +91  89402   62025 ').phone, { display: '+91 89402 62025', tel: '+918940262025' });
  assert.deepEqual(parsePhone('0422 123 4567').phone, { display: '0422 123 4567', tel: '04221234567' });
});

test('phone: rejects other characters and wrong digit counts', () => {
  assert.ok(parsePhone('+91-89402-62025').error);
  assert.ok(parsePhone('91+8940262025').error);
  assert.ok(parsePhone('abc 1234567').error);
  assert.ok(parsePhone('123 456').error); // 6 digits
  assert.ok(parsePhone('1234567890123456').error); // 16 digits
  assert.equal(parsePhone('1234567').error, undefined);
  assert.equal(parsePhone('+123456789012345').error, undefined);
});

test('top bar input: primary required when numbers are sent, additional optional', () => {
  const ok = parseSiteSettingsInput({ topbar_bg: '#C58A16', phone_primary: '+91 89402 62025', phone_secondary: '' });
  assert.deepEqual(ok.errors, {});
  assert.equal(ok.data.topbar_bg, '#c58a16');
  assert.deepEqual(ok.phones, { primary: { display: '+91 89402 62025', tel: '+918940262025' }, secondary: null });

  const bad = parseSiteSettingsInput({ topbar_bg: 'red', phone_primary: ' ', phone_secondary: '12' });
  assert.ok(bad.errors.topbar_bg && bad.errors.phone_primary && bad.errors.phone_secondary);

  // Colour-only requests (no phone keys) leave the numbers alone.
  const colourOnly = parseSiteSettingsInput({ topbar_bg: '#ffffff' });
  assert.deepEqual(colourOnly.errors, {});
  assert.equal(colourOnly.phones, undefined);
});

test('top bar phones: replace entries 1–2, keep later entries and extra keys; empty additional removes entry 2', () => {
  const current = [
    { display: 'old 1', tel: '1', note: 'x' },
    { display: 'old 2', tel: '2' },
    { display: 'third', tel: '3' },
  ];
  const a = { display: '+91 1111 111', tel: '+911111111' };
  const b = { display: '+91 2222 222', tel: '+912222222' };
  assert.deepEqual(mergeTopBarPhones(current, { primary: a, secondary: b }), [{ ...a, note: 'x' }, b, current[2]]);
  assert.deepEqual(mergeTopBarPhones(current.slice(0, 2), { primary: a, secondary: null }), [{ ...a, note: 'x' }]);
  assert.deepEqual(mergeTopBarPhones(null, { primary: a, secondary: null }), [a]);
});

test('top bar colours: default keeps the original look; presets get text with at least 4.5:1 contrast', () => {
  assert.deepEqual(topbarColors('#ffffff'), { bg: '#ffffff', text: '#222222', icon: '#52525b' });
  assert.deepEqual(topbarColors('nonsense'), { bg: '#ffffff', text: '#222222', icon: '#52525b' });
  for (const p of TOPBAR_PRESETS) {
    const c = topbarColors(p.hex);
    assert.ok(contrastRatio(c.bg, c.text) >= 4.5, `${p.label}: ${contrastRatio(c.bg, c.text)}`);
  }
  assert.equal(topbarColors('#171717').text, '#ffffff');
  assert.equal(topbarColors('#c58a16').text, '#000000');
});
