// The eight risk checks. Each returns { ok: true, ...data }, or { ok: false, reason }
// when it could not run, so a missing API key or timeout never looks like a pass.

import { execFile } from 'child_process';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { ethers } from 'ethers';
import { decodeCall, isContractCode, isDrain, scanOpcodes } from './evm.js';

const CHAIN_ID = 11155111; // Sepolia
const PUBLIC_RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const unavailable = (reason) => ({ ok: false, reason });

const rpcUrl = () => (process.env.ALCHEMY_KEY
  ? `https://eth-sepolia.g.alchemy.com/v2/${process.env.ALCHEMY_KEY}` : PUBLIC_RPC);

async function getJson(url, opts = {}) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Run a check, turning any error into an "unavailable" result. */
export async function guard(fn) {
  try { return await fn(); } catch (err) { return unavailable(err.name === 'TimeoutError' ? 'timed out' : err.message); }
}

async function checkWhale(token) {
  const key = process.env.MORALIS_KEY;
  if (!key) return unavailable('MORALIS_KEY not set');
  const data = await getJson(
    `https://deep-index.moralis.io/api/v2.2/erc20/${token}/owners?chain=sepolia&limit=1`,
    { headers: { 'X-API-Key': key } },
  );
  const top = data.result?.[0];
  if (!top) return unavailable('no holder data');
  return { ok: true, percent: Math.round(parseFloat(top.percentage_relative_to_total_supply || 0)) };
}

async function checkActivity(address) {
  const { DUNE_KEY: key, DUNE_QUERY_ID: query } = process.env;
  if (!key || !query) return unavailable('DUNE_KEY or DUNE_QUERY_ID not set');
  const headers = { 'X-Dune-API-Key': key, 'Content-Type': 'application/json' };
  const run = await getJson(`https://api.dune.com/api/v1/query/${query}/execute`, {
    method: 'POST', headers, body: JSON.stringify({ query_parameters: { address } }),
  });
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const res = await getJson(`https://api.dune.com/api/v1/execution/${run.execution_id}/results`, { headers });
    const row = res.result?.rows?.[0];
    if (row) return { ok: true, tvlDrop: row.tvl_change_pct < -30, lowActivity: row.active_addresses_7d < 50 };
  }
  return unavailable('no result from Dune');
}

async function checkVerification(address) {
  const key = process.env.ETHERSCAN_KEY;
  if (!key) return unavailable('ETHERSCAN_KEY not set');
  const data = await getJson(
    `https://api.etherscan.io/v2/api?chainid=${CHAIN_ID}&module=contract&action=getsourcecode&address=${address}&apikey=${key}`,
  );
  if (data.status !== '1' || !data.result?.[0]) return unavailable('Etherscan rejected the request');
  const source = data.result[0].SourceCode || '';
  return { ok: true, verified: source.length > 0, source };
}

async function checkSlither(verification) {
  if (!verification.ok || !verification.verified) return unavailable('needs verified source');
  const source = verification.source;
  if (source.trimStart().startsWith('{')) return unavailable('multi-file source not supported yet');
  const dir = await mkdtemp(join(tmpdir(), 'chainguardian-'));
  try {
    const file = join(dir, 'Contract.sol');
    await writeFile(file, source);
    // Slither exits non-zero when it finds issues, so rely on its JSON instead.
    const out = await new Promise((resolve) => {
      execFile('slither', [file, '--json', '-'], { timeout: 9000, maxBuffer: 2e7 }, (_err, stdout) => resolve(stdout));
    });
    if (!out) return unavailable('Slither is not installed or failed');
    const report = JSON.parse(out);
    if (!report.success) return unavailable('Slither could not compile the source');
    const bugs = (report.results?.detectors || [])
      .filter((d) => d.impact === 'High' || d.impact === 'Medium')
      .slice(0, 5)
      .map((d) => `${d.check} (${d.impact})`);
    return { ok: true, bugs };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function checkSimulation(tx, call) {
  if (!process.env.ALCHEMY_KEY) return unavailable('ALCHEMY_KEY not set');
  if (!tx.from) return unavailable('no sender address');
  const data = await getJson(rpcUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 1, jsonrpc: '2.0', method: 'alchemy_simulateAssetChanges',
      params: [{ from: tx.from, to: tx.to, data: tx.data || '0x', value: tx.value || '0x0' }],
    }),
  });
  if (!data.result || data.result.error) return unavailable('simulation failed');
  return { ok: true, drain: isDrain(data.result.changes, tx.from, call.kind) };
}

async function checkGoPlus(address) {
  const data = await getJson(
    `https://api.gopluslabs.io/api/v1/token_security/${CHAIN_ID}?contract_addresses=${address}`,
  );
  const token = data.result?.[address.toLowerCase()];
  if (data.code !== 1 || !token) return unavailable('token not in the GoPlus database');
  return {
    ok: true,
    honeypot: token.is_honeypot === '1' || token.cannot_sell_all === '1',
    creatorHistory: token.honeypot_with_same_creator === '1',
  };
}

async function checkBytecode(address) {
  const { result: code, error } = await getJson(rpcUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'eth_getCode', params: [address, 'latest'] }),
  });
  if (error || typeof code !== 'string') return unavailable('RPC error');
  if (!isContractCode(code)) return { ok: true, isContract: false, delegateCall: 0, selfDestruct: 0 };
  return { ok: true, isContract: true, ...scanOpcodes(code) };
}

export async function runChecks(tx) {
  const address = ethers.getAddress(tx.to.toLowerCase());
  const call = decodeCall(tx.data);
  const verifying = guard(() => checkVerification(address));
  const [whale, activity, verification, slither, simulation, goplus, bytecode] = await Promise.all([
    guard(() => checkWhale(address)),
    guard(() => checkActivity(address)),
    verifying,
    guard(async () => checkSlither(await verifying)),
    guard(() => checkSimulation(tx, call)),
    guard(() => checkGoPlus(address)),
    guard(() => checkBytecode(address)),
  ]);
  return { whale, activity, slither, approval: { ok: true, ...call }, verification, simulation, goplus, bytecode };
}
