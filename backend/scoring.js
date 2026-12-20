// Turns check results into a score. Pure, so every rule can be unit tested.
//
// A check is { ok: true, ...data } or { ok: false, reason }. A check that did
// not run is never counted as a pass: it is listed in `unavailable`.

export const CHECKS = ['whale', 'activity', 'slither', 'approval', 'verification', 'simulation', 'goplus', 'bytecode'];

// Without these we cannot say anything useful about an unknown contract.
const ESSENTIAL = ['verification', 'bytecode'];

export function scoreRisk(results) {
  const flags = [];
  let score = 0;
  const add = (points, flag) => { score += points; flags.push(flag); };
  const r = (name) => (results[name]?.ok ? results[name] : {});

  const isContract = r('bytecode').isContract;
  const unverified = isContract !== false && r('verification').verified === false;

  if (r('whale').percent > 50) add(25, `One wallet holds ${r('whale').percent}% of the supply`);
  if (r('activity').tvlDrop) add(20, 'Liquidity dropped by more than 30%');
  if (r('activity').lowActivity) add(10, 'Fewer than 50 active addresses this week');
  const bugs = r('slither').bugs || [];
  if (bugs.length) add(Math.min(bugs.length * 10, 30), `Slither: ${bugs[0]}`);
  if (r('approval').unlimited) add(20, 'Unlimited approval');
  if (unverified) add(15, 'Contract source is not verified');
  if (r('simulation').drain) add(25, 'Simulation moves your tokens out and returns nothing');
  if (r('goplus').honeypot) add(100, 'GoPlus: honeypot or cannot sell');
  if (r('goplus').creatorHistory) add(50, 'GoPlus: creator has made honeypots before');
  if (r('bytecode').delegateCall > 0 && unverified) add(15, 'Unverified code uses DELEGATECALL');
  if (r('bytecode').selfDestruct > 0) add(15, 'Contract can self-destruct');

  // This pair is the usual wallet-drainer pattern, so never call it low risk.
  if (r('approval').unlimited && unverified) score = Math.max(score, 50);
  score = Math.min(score, 100);

  // Checks on contract code do not apply when sending to an ordinary wallet.
  const skipped = isContract === false ? ['whale', 'activity', 'slither', 'verification', 'goplus'] : [];
  const unavailable = CHECKS.filter((c) => !skipped.includes(c) && !results[c]?.ok);
  const blind = ESSENTIAL.some((c) => unavailable.includes(c));

  let verdict = 'low';
  if (score >= 90) verdict = 'critical';
  else if (score >= 70) verdict = 'high';
  else if (score > 30) verdict = 'medium';
  else if (blind) verdict = 'incomplete';

  return { score, verdict, flags, unavailable };
}
