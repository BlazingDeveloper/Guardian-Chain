import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../app.js';

delete process.env.GEMINI_KEY;
let server;
let base;
let runChecks = async () => ({});

before(async () => {
  server = createApp({ runChecks: (tx) => runChecks(tx) }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const risk = (tx) => fetch(`${base}/risk`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tx }),
});

test('rejects a missing or malformed address', async () => {
  assert.equal((await risk({})).status, 400);
  assert.equal((await risk({ to: '0x123' })).status, 400);
});

test('reports checks that did not run as null', async () => {
  const body = await (await risk({ to: `0x${'1'.repeat(40)}` })).json();
  assert.equal(body.verdict, 'incomplete');
  assert.equal(body.checks.honeypot, null);
});

test('flags an approval whose spender is blocklisted', async () => {
  const spender = '4676d66b0d5bebe27d99d9c4529ea53c179cd9d2'.padStart(64, '0');
  const body = await (await risk({ to: `0x${'1'.repeat(40)}`, data: `0x095ea7b3${spender}${'f'.repeat(64)}` })).json();
  assert.equal(body.verdict, 'critical');
  assert.equal(body.checks.unlimited, true);
});

test('a crash is an error, not a low score', async () => {
  runChecks = async () => { throw new Error('boom'); };
  const res = await risk({ to: `0x${'2'.repeat(40)}` });
  assert.equal(res.status, 500);
  assert.equal((await res.json()).risk, undefined);
});
