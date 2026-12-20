import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECKS, scoreRisk } from '../scoring.js';

const clean = () => ({
  whale: { ok: true, percent: 4 },
  activity: { ok: true, tvlDrop: false, lowActivity: false },
  slither: { ok: true, bugs: [] },
  approval: { ok: true, unlimited: false },
  verification: { ok: true, verified: true },
  simulation: { ok: true, drain: false },
  goplus: { ok: true, honeypot: false, creatorHistory: false },
  bytecode: { ok: true, isContract: true, delegateCall: 0, selfDestruct: 0 },
});

test('a clean contract is low risk', () => {
  assert.deepEqual(scoreRisk(clean()), { score: 0, verdict: 'low', flags: [], unavailable: [] });
});

test('when no check runs the result is incomplete, never low', () => {
  const none = Object.fromEntries(CHECKS.map((c) => [c, { ok: false }]));
  const result = scoreRisk(none);
  assert.equal(result.verdict, 'incomplete');
  assert.deepEqual(result.unavailable, CHECKS);
});

test('unlimited approval to unverified code scores at least 50', () => {
  const r = scoreRisk({ ...clean(), approval: { ok: true, unlimited: true }, verification: { ok: true, verified: false } });
  assert.equal(r.score, 50);
  assert.equal(r.verdict, 'medium');
});

test('a honeypot is critical and the score stays at 100', () => {
  const r = scoreRisk({ ...clean(), goplus: { ok: true, honeypot: true, creatorHistory: true } });
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'critical');
});

test('sending to a wallet does not need contract checks', () => {
  const r = scoreRisk({
    approval: { ok: true }, simulation: { ok: true }, bytecode: { ok: true, isContract: false },
    verification: { ok: true, verified: false },
  });
  assert.deepEqual(r, { score: 0, verdict: 'low', flags: [], unavailable: [] });
});
