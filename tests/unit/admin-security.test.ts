import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_SECRET_KEY = 'unit-test-key';

import { MAX_FAILURES_PER_EMAIL as MAX, lockedUntil, clientIp } from '../../src/lib/admin/throttle-rules';
import {
  DEVICE_COOKIE,
  SESSION_COOKIE,
  SESSION_IDLE_SECONDS,
  SESSION_MAX_SECONDS,
  isAllowedEmail,
  isSameOrigin,
  readDeviceToken,
  readSessionToken,
  signToken,
} from '../../src/lib/admin/session-token';
import { passwordProblem, passwordStrength } from '../../src/lib/validators/password-policy';

const MIN = 60_000;

test('lockout: 5 failures in 15 minutes lock for 15, then the wait doubles up to 4 hours', () => {
  const t = 1_000 * MIN;
  const five = [0, 1, 2, 3, 4].map((m) => t + m * MIN);
  assert.equal(lockedUntil([], MAX), 0);
  assert.equal(lockedUntil(five.slice(0, 4), MAX), 0);
  assert.equal(lockedUntil(five, MAX), t + 19 * MIN);
  assert.equal(lockedUntil([...five].reverse(), MAX), t + 19 * MIN, 'order does not matter');
  const sixth = t + 20 * MIN;
  assert.equal(lockedUntil([...five, sixth], MAX), sixth + 30 * MIN);
  const many = [...five, ...Array.from({ length: 10 }, (_, i) => t + (i + 1) * 300 * MIN)];
  assert.equal(lockedUntil(many, MAX), t + 3000 * MIN + 240 * MIN);
});

test('lockout: failures spread over more than 15 minutes do not lock', () => {
  assert.equal(lockedUntil([0, 10, 20, 30, 40, 50].map((m) => (m + 100) * MIN), MAX), 0);
});

test('session token: valid, idle, too old, changed and used for another cookie', async () => {
  const now = 2_000_000;
  const token = (i: number, l: number) => signToken(SESSION_COOKIE, { u: 'user', s: 'session', i, l });
  assert.equal((await readSessionToken(await token(now - 100, now - 10), now))?.u, 'user');
  assert.equal(await readSessionToken(await token(now - 2 * SESSION_IDLE_SECONDS, now - SESSION_IDLE_SECONDS), now), null);
  assert.equal(await readSessionToken(await token(now - SESSION_MAX_SECONDS, now - 1), now), null);
  const good = await token(now, now);
  const [, sig] = good.split('.');
  const forged = btoa(JSON.stringify({ u: 'other', s: 'session', i: now, l: now })).replace(/=+$/, '');
  assert.equal(await readSessionToken(`${forged}.${sig}`, now), null);
  assert.equal(await readDeviceToken(good, now), null);
  assert.equal(await readSessionToken(await signToken(DEVICE_COOKIE, { u: 'user', s: 'session', i: now, l: now }), now), null);
  for (const junk of [undefined, '', '.', 'a.b', 'a.b.c', '%%%.%%%']) assert.equal(await readSessionToken(junk, now), null);
});

test('allowlist: empty allows every admin, otherwise only the listed addresses', () => {
  assert.equal(isAllowedEmail('a@example.com', ''), true);
  assert.equal(isAllowedEmail('A@Example.com', 'b@example.com, a@example.com'), true);
  assert.equal(isAllowedEmail('c@example.com', 'b@example.com, a@example.com'), false);
  assert.equal(isAllowedEmail(undefined, 'a@example.com'), false);
});

test('CSRF: the Origin must name the host', () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k] ?? null });
  assert.equal(isSameOrigin(h({ origin: 'https://site.in', host: 'site.in' })), true);
  assert.equal(isSameOrigin(h({ origin: 'https://site.in', host: 'internal:3000', 'x-forwarded-host': 'site.in' })), true);
  assert.equal(isSameOrigin(h({ origin: 'https://evil.example', host: 'site.in' })), false);
  assert.equal(isSameOrigin(h({ origin: 'null', host: 'site.in' })), false);
  assert.equal(isSameOrigin(h({ host: 'site.in' })), false);
});

test('client address: the trusted header wins when it is configured', () => {
  const h = { get: (k: string) => ({ 'x-forwarded-for': '1.1.1.1', 'cf-connecting-ip': '2.2.2.2' })[k] ?? null };
  assert.equal(clientIp(h), '1.1.1.1');
  process.env.TRUSTED_IP_HEADER = 'cf-connecting-ip';
  assert.equal(clientIp(h), '2.2.2.2');
  delete process.env.TRUSTED_IP_HEADER;
});

test('password policy', () => {
  const ok = 'river-Lamp-84-tiger';
  assert.equal(passwordProblem(ok, { email: 'owner@example.com', current: 'something else' }), null);
  assert.match(passwordProblem('short-1A') ?? '', /at least 12/);
  assert.match(passwordProblem('Owner@Example.com', { email: 'owner@example.com' }) ?? '', /email/);
  assert.match(passwordProblem(ok, { current: ok }) ?? '', /different/);
  for (const common of ['Password1234', '123456789012', 'aaaaaaaaaaaa', 'abcabcabcabc']) assert.match(passwordProblem(common) ?? '', /common/, common);
  assert.match(passwordProblem('x1'.padEnd(80, 'abcdefghij')) ?? '', /too long/);
  assert.equal(passwordStrength('Password1234'), 0);
  assert.equal(passwordStrength('mnbvcxzlkjhg'), 1);
  assert.equal(passwordStrength(ok), 3);
});
