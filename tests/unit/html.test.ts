import { test } from 'node:test';
import assert from 'node:assert/strict';
import { html, raw, richTitle, safeUrl, jsonScript } from '../../src/views/html';

test('interpolated values are HTML-escaped', () => {
  const out = html`<p title="${'"><script>'}">${'<img src=x onerror=alert(1)>'}</p>`.value;
  assert.equal(out, '<p title="&quot;&gt;&lt;script&gt;">&lt;img src=x onerror=alert(1)&gt;</p>');
});

test('nested html and raw() pass through unescaped; arrays join with newlines', () => {
  const items = ['a', 'b'].map((x) => html`<li>${x}</li>`);
  assert.equal(html`<ul>${items}</ul>`.value, '<ul><li>a</li>\n<li>b</li></ul>');
  assert.equal(html`${raw('<br>')}`.value, '<br>');
});

test('null/undefined/false render as nothing', () => {
  assert.equal(html`[${null}${undefined}${false}]`.value, '[]');
});

test('richTitle escapes first, then applies *accent* and line breaks', () => {
  assert.equal(richTitle('A & *B*\nC').value, 'A &amp; <span class="gold-accent">B</span><br>C');
  assert.equal(richTitle('*<b>x</b>*').value, '<span class="gold-accent">&lt;b&gt;x&lt;/b&gt;</span>');
});

test('safeUrl blocks javascript: and data: URLs', () => {
  assert.equal(safeUrl('javascript:alert(1)'), '#');
  assert.equal(safeUrl(' JavaScript:alert(1)'), '#');
  assert.equal(safeUrl('data:text/html,x'), '#');
  assert.equal(safeUrl('/packages/ooty'), '/packages/ooty');
  assert.equal(safeUrl('https://wa.me/1'), 'https://wa.me/1');
  assert.equal(safeUrl('tel:+911'), 'tel:+911');
  assert.equal(safeUrl(''), '#');
});

test('jsonScript cannot break out of its <script> tag', () => {
  const out = jsonScript({ t: '</script><script>alert(1)</script>' }).value;
  assert.ok(!out.includes('</script>'));
  assert.deepEqual(JSON.parse(out), { t: '</script><script>alert(1)</script>' });
});
