import { readFileSync } from 'fs';
import cors from 'cors';
import { ethers } from 'ethers';
import express from 'express';
import { aiExplain } from './ai.js';
import { runChecks as liveChecks } from './checks.js';
import { decodeCall } from './evm.js';
import { describeCall, hindiFor } from './explain.js';
import { CHECKS, scoreRisk } from './scoring.js';

const load = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const KNOWN_PROTOCOLS = load('./registry.json');
const BLOCKLIST = load('./blocklist.json');

/** Build the API. Tests pass their own `runChecks` so they need no network. */
export function createApp({ runChecks = liveChecks } = {}) {
  const app = express();
  app.use(cors({ origin: '*' }));
  app.use(express.json({ limit: '2mb' }));

  app.get('/', (_req, res) => {
    res.json({ status: 'online', service: 'ChainGuardian Risk API', checks: CHECKS.length, network: 'sepolia' });
  });

  app.post('/risk', async (req, res) => {
    const started = Date.now();
    const tx = req.body?.tx;
    if (!tx || !ethers.isAddress(String(tx.to || '').toLowerCase())) {
      return res.status(400).json({ error: 'tx.to must be a valid address' });
    }

    const call = decodeCall(tx.data);
    const target = tx.to.toLowerCase();
    const listed = BLOCKLIST[target] || (call.spender && BLOCKLIST[call.spender]);
    const protocol = KNOWN_PROTOCOLS[target];

    try {
      let risk;
      let results = {};
      if (listed) {
        risk = { score: 99, verdict: 'critical', flags: [`Blocklisted address: ${listed}`], unavailable: [] };
      } else if (protocol) {
        risk = { score: 0, verdict: 'low', flags: [`Known protocol: ${protocol.name}`], unavailable: [] };
      } else {
        results = await runChecks(tx);
        risk = scoreRisk(results);
      }
      const ai = await aiExplain(risk);
      return res.json({
        risk: risk.score,
        verdict: risk.verdict,
        aiExplain: ai.text,
        explainedBy: ai.source,
        hindi: hindiFor(risk.verdict),
        humanTranslation: describeCall(call),
        flags: risk.flags,
        unavailable: risk.unavailable,
        slither: results.slither?.bugs || [],
        whale: results.whale?.percent ?? null,
        checks: {
          unlimited: call.unlimited,
          unverified: results.verification?.ok ? !results.verification.verified : null,
          drainDetected: results.simulation?.ok ? results.simulation.drain : null,
          honeypot: results.goplus?.ok ? results.goplus.honeypot : null,
        },
        responseMs: Date.now() - started,
        offline: false,
      });
    } catch (err) {
      console.error('[/risk]', err);
      return res.status(500).json({ error: 'Analysis failed', offline: true });
    }
  });

  return app;
}
