// =====================================================================
// LAYER 1: LOOKALIKE DOMAIN CHECK
// =====================================================================

const PROTECTED_DOMAINS = [
  'app.uniswap.org',
  'uniswap.org',
  'aave.com',
  'opensea.io',
  'blur.io',
  'curve.fi',
  'pancakeswap.finance',
  'lido.fi',
  'makerdao.com',
  'microsoft.com' 
];

function levenshteinDistance(a, b) {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, Math.min(matrix[i][j - 1] + 1, matrix[i - 1][j] + 1));
      }
    }
  }
  return matrix[b.length][a.length];
}
// =====================================================================
// LAYER 2: SCAM WORDING CHECK (keyword match)
// =====================================================================

function scanPageForSocialEngineering() {
  // Grab text from the page, clean it up, take the first 1500 chars
  const pageText = document.body.innerText.replace(/\s+/g, ' ').toLowerCase().substring(0, 1500);
  
  // High-risk Web3 phishing keywords (FOMO, urgency, fake promises)
  const riskKeywords = [
    'claim airdrop', 'limited time', 'multiplier', 'guaranteed return', 
    'connect to claim', 'verify your wallet', 'double your', 'giveaway',
    'eligibility check', 'hurry', 'airdrop'
  ];
  
  let riskScore = 0;
  const foundTriggers = [];

  riskKeywords.forEach(word => {
    if (pageText.includes(word)) {
      riskScore += 25;
      foundTriggers.push(word);
    }
  });

  // If score is high enough, trigger the UI warning
  if (riskScore >= 50) {
    injectPhishingBanner(foundTriggers);
  }
}

function injectPhishingBanner(triggers) {
  // Don't inject twice
  if (document.getElementById('cg-phishing-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'cg-phishing-banner';
  banner.innerHTML = `
    <div style="display: flex; align-items: center; justify-content: center; gap: 12px; padding: 12px; background: rgba(255, 59, 59, 0.1); border-bottom: 1px solid rgba(255, 59, 59, 0.3); backdrop-filter: blur(10px); color: #FF3B3B; font-family: system-ui, sans-serif; font-size: 13px; z-index: 2147483647; position: fixed; top: 0; left: 0; right: 0;">
      <span style="font-size: 16px;">🚨</span>
      <strong>ChainGuardian warning:</strong> High social engineering risk detected on this page. 
      <span style="opacity: 0.8;">(Triggers: ${triggers.slice(0,2).join(', ')})</span>
      <button onclick="this.parentElement.remove()" style="background: transparent; border: 1px solid #FF3B3B; color: #FF3B3B; border-radius: 4px; padding: 4px 8px; margin-left: 12px; cursor: pointer; font-size: 11px;">Dismiss</button>
    </div>
  `;
  document.body.prepend(banner);
}

// Run the scan exactly 1.5 seconds after the page loads to ensure React/Vue apps have rendered text
window.addEventListener('load', () => {
  setTimeout(scanPageForSocialEngineering, 1500);
});
function checkDomainPhishing() {
  const currentHostname = window.location.hostname.replace(/^www\./, '').toLowerCase();
  if (PROTECTED_DOMAINS.includes(currentHostname) || currentHostname === 'localhost' || currentHostname === '127.0.0.1') {
    return null; 
  }
  for (const target of PROTECTED_DOMAINS) {
    const distance = levenshteinDistance(currentHostname, target);
    if (distance > 0 && distance <= 2 && Math.abs(currentHostname.length - target.length) <= 2) {
      return { fake: currentHostname, real: target };
    }
  }
  return null; 
}

(function () {
  // ─── Patch ethereum provider ─────────────────────────────────────────────────
  function patchProvider(provider) {
    if (!provider || provider.__chainGuardianPatched) return;
    provider.__chainGuardianPatched = true;

    const originalRequest = provider.request.bind(provider);

    provider.request = async function (args) {
      const tx = args.method === 'eth_sendTransaction' && args.params && args.params[0];
      if (!tx) return originalRequest(args);

      const result = await analyzeTransaction(tx);
      if (result.disabled) return originalRequest(args);

      const userChoice = await showRiskPopup(result);
      if (userChoice === 'block') {
        const err = new Error('ChainGuardian: transaction blocked by user');
        err.code = 4001; // EIP-1193: user rejected the request
        throw err;
      }
      return originalRequest(args);
    };
  }

  // ─── Ask the extension to analyze the transaction ────────────────────────────
  function analyzeTransaction(tx) {
    return new Promise((resolve) => {
      const id = crypto.randomUUID(); // keeps simultaneous requests apart
      const finish = (result) => {
        clearTimeout(timer);
        window.removeEventListener('CG_RESPONSE_READY', onResponse);
        resolve(result);
      };
      const onResponse = (e) => {
        let reply;
        try { reply = JSON.parse(e.detail); } catch { return; }
        if (reply.id !== id) return;
        const r = reply.result;
        // Anything without a real score is a failure, never a pass.
        finish(r && (r.disabled || typeof r.risk === 'number') ? r : localFallbackCheck(tx));
      };
      const timer = setTimeout(() => finish(localFallbackCheck(tx)), 20000);
      window.addEventListener('CG_RESPONSE_READY', onResponse);
      window.dispatchEvent(new CustomEvent('CG_REQUEST_ANALYSIS', { detail: JSON.stringify({ id, tx }) }));
    });
  }

  // ─── Local fallback when the API cannot be reached ───────────────────────────
  function localFallbackCheck(tx) {
    const unlimited = /^0x095ea7b3.{64}f{64}/i.test(tx.data || '');
    return {
      risk: unlimited ? 50 : 0,
      verdict: unlimited ? 'medium' : 'incomplete',
      aiExplain: unlimited
        ? 'The ChainGuardian API is offline. This transaction gives unlimited access to your tokens.'
        : 'The ChainGuardian API is offline, so this transaction has not been checked.',
      hindi: 'पूरी जाँच नहीं हो सकी। सावधानी से आगे बढ़ें।',
      slither: [],
      whale: null,
      checks: { unlimited },
      offline: true,
    };
  }

  // ─── Show risk popup ─────────────────────────────────────────────────────────
function showRiskPopup(result) {
  return new Promise((resolve) => {
    const existing = document.getElementById('cg-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'cg-overlay';

    const LOOK = {
      critical: ['#FF3B3B', 'CRITICAL DANGER'],
      high: ['#FF3B3B', 'HIGH RISK'],
      medium: ['#FF8C00', 'MEDIUM RISK'],
      incomplete: ['#F0C040', 'NOT FULLY CHECKED'],
      low: ['#00FF88', 'LOW RISK'],
    };
    const [riskColor, riskLabel] = LOOK[result.verdict] || LOOK.incomplete;
    const looksFine = result.verdict === 'low';
    const pillHtml = `<div class="cg-pill" style="background: ${riskColor}26; color: ${riskColor}; border: 1px solid ${riskColor}4d;">${looksFine ? 'No major risks found' : 'Check before you sign'}</div>`;
    // null means the check did not run, which is different from passing it.
    const row = (name, value, bad, good) => `<tr><td>${name}</td><td>${value == null ? 'Not checked' : value ? `<span style="color:#FF3B3B">${bad}</span>` : good}</td></tr>`;
    const checks = result.checks || {};

    const rawAiText = result.aiExplain || 'Risk signals detected.';
    const aiSentences = rawAiText.split('. ').filter(s => s.trim().length > 0);
    const aiBulletsHtml = aiSentences.map(sentence => `
      <div class="cg-ai-bullet">
        <span class="cg-bullet-icon">✦</span>
        <span class="cg-bullet-text">${escHtml(sentence.replace(/\.$/, ''))}.</span>
      </div>
    `).join('');

    const hindiMsg = escHtml(result.hindi || '');

    const domainWarning = checkDomainPhishing();

    // DYNAMIC BUTTON LOGIC
    let actionBtnsHtml = '';
    if (looksFine) {
      // Low-risk UI
      actionBtnsHtml = `
        <button id="cg-btn-cancel" class="cg-btn-secondary">Go Back</button>
        <button id="cg-btn-proceed" class="cg-btn-primary-safe">Continue</button>
      `;
    } else {
      // Danger UI
      actionBtnsHtml = `
        <button id="cg-btn-block" class="cg-btn-primary-danger">🛡️ BLOCK TRANSACTION</button>
        <button id="cg-btn-force" class="cg-btn-secondary">Force Approve</button>
      `;
    }

    overlay.innerHTML = `
      <style>
        #cg-overlay {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(4, 4, 9, 0.9);
          z-index: 2147483647;
          display: flex; align-items: center; justify-content: center;
          font-family: 'Segoe UI', system-ui, sans-serif;
          backdrop-filter: blur(8px);
        }
        
        #cg-card {
          background: rgba(13, 13, 21, 0.85);
          position: relative;
          overflow: hidden; 
          border: 1px solid transparent; 
          border-image: linear-gradient(to bottom right, ${riskColor}, rgba(255,255,255,0.1)) 1;
          backdrop-filter: blur(20px); 
          -webkit-backdrop-filter: blur(20px);
          padding: 32px;
          max-width: 480px; width: 95%;
          max-height: 90vh;
          overflow-y: auto;
          animation: cgSlideIn 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        }

        #cg-risk-score {
          font-size: 72px; font-weight: 950; letter-spacing: -4px; margin: 0;
          background: linear-gradient(to bottom, #fff, ${riskColor});
          -webkit-background-clip: text; -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 0 25px ${riskColor}66);
          line-height: 1;
        }

        #cg-card::-webkit-scrollbar { width: 6px; }
        #cg-card::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }

        @keyframes cgSlideIn { from { transform: translateY(40px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        
        .cg-pill { display: inline-flex; align-items: center; gap: 6px; padding: 6px 16px; border-radius: 30px; font-size: 11px; font-weight: 800; text-transform: uppercase; margin-bottom: 16px; }
        .cg-ai-bullet { display: flex; align-items: flex-start; gap: 10px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.05); padding: 12px 16px; border-radius: 12px; margin-bottom: 8px; }
        .cg-bullet-icon { color: ${riskColor}; font-size: 14px; }
        .cg-bullet-text { color: #E2E8F0; font-size: 14px; line-height: 1.5; }

        #cg-details-pane { display: none; margin-top: 20px; border-top: 1px solid rgba(255,255,255,0.1); padding-top: 20px; }
        .cg-table { width: 100%; border-collapse: collapse; font-size: 12px; background: #000; border-radius: 8px; }
        .cg-table th { color: #666; padding: 10px; text-align: left; }
        .cg-table td { padding: 10px; border-bottom: 1px solid rgba(255,255,255,0.05); color: #ccc; }
        .cg-highlight { color: ${riskColor}; font-weight: 700; }

        #cg-toggle-details { background: transparent; color: #888; border: none; font-size: 11px; cursor: pointer; margin: 16px auto; display: block; text-transform: uppercase; }
        #cg-hindi { color: #f0c040; font-size: 13px; background: rgba(240, 192, 64, 0.1); border-radius: 8px; padding: 12px; margin-bottom: 20px; border: 1px solid rgba(240, 192, 64, 0.2); text-align: center; }
        
        /* DYNAMIC BUTTON STYLES */
        #cg-btns { display: flex; gap: 12px; }
        .cg-btn-primary-danger { flex: 1; background: #FF3B3B; color: #fff; border: none; border-radius: 12px; padding: 16px; font-weight: 800; font-size: 14px; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 15px rgba(255,59,59,0.3); }
        .cg-btn-primary-danger:hover { transform: translateY(-2px); filter: brightness(1.1); box-shadow: 0 8px 25px rgba(255,59,59,0.5); }
        
        .cg-btn-primary-safe { flex: 1; background: #00FF88; color: #000; border: none; border-radius: 12px; padding: 16px; font-weight: 800; font-size: 14px; cursor: pointer; transition: all 0.2s; box-shadow: 0 4px 15px rgba(0,255,136,0.3); }
        .cg-btn-primary-safe:hover { transform: translateY(-2px); filter: brightness(1.1); box-shadow: 0 8px 25px rgba(0,255,136,0.5); }
        
        .cg-btn-secondary { flex: 1; background: rgba(255,255,255,0.03); color: #888; border: 1px solid #333; border-radius: 12px; padding: 16px; font-weight: 600; font-size: 13px; cursor: pointer; transition: all 0.2s; }
        .cg-btn-secondary:hover { border-color: #666; color: #fff; background: rgba(255,255,255,0.08); }
      </style>
      
      <div id="cg-card">
        <div style="text-align: center; margin-bottom: 24px;">
          ${pillHtml}
          <h1 id="cg-risk-score">${result.verdict === 'incomplete' ? '?' : `${Number(result.risk)}%`}</h1>
          <p style="color: ${riskColor}; font-size: 11px; font-weight: 800; letter-spacing: 4px; text-transform: uppercase;">${riskLabel}</p>
        </div>
        
        <div id="cg-ai-container">${aiBulletsHtml}</div>

        <button id="cg-toggle-details">📊 View Analysis Data ▾</button>

        <div id="cg-details-pane">
          <table class="cg-table">
            <thead><tr><th>Check</th><th>Result</th></tr></thead>
            <tbody>
              ${row('Website address', Boolean(domainWarning), domainWarning ? `Looks like a fake of ${escHtml(domainWarning.real)}` : '', 'No lookalike found')}
              ${row('Top holder', result.whale == null ? null : result.whale > 50, `Holds ${Number(result.whale)}%`, `Holds ${Number(result.whale)}%`)}
              ${row('Approval', checks.unlimited, 'Unlimited', 'Limited or none')}
              ${row('Source code', checks.unverified, 'Not verified', 'Verified')}
              ${row('Simulation', checks.drainDetected, 'Drains tokens', 'No drain')}
              ${row('Honeypot', checks.honeypot, 'Detected', 'Not detected')}
            </tbody>
          </table>
        </div>
        
        <div id="cg-hindi">${hindiMsg}</div>
        
        <div id="cg-btns">
          ${actionBtnsHtml}
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    // DYNAMIC BUTTON LISTENERS
    if (looksFine) {
      document.getElementById('cg-btn-proceed').onclick = () => { overlay.remove(); resolve('approve'); };
      document.getElementById('cg-btn-cancel').onclick = () => { overlay.remove(); resolve('block'); };
    } else {
      document.getElementById('cg-btn-block').onclick = () => { overlay.remove(); resolve('block'); };
      document.getElementById('cg-btn-force').onclick = () => { overlay.remove(); resolve('approve'); };
    }
    
    const toggleBtn = document.getElementById('cg-toggle-details');
    const detailsPane = document.getElementById('cg-details-pane');

    toggleBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (detailsPane.style.display === 'block') {
        detailsPane.style.display = 'none';
        toggleBtn.innerHTML = '📊 VIEW ANALYSIS DATA ▾';
      } else {
        detailsPane.style.display = 'block';
        toggleBtn.innerHTML = '▴ HIDE ANALYSIS DATA';
        document.getElementById('cg-card').scrollTo({ top: document.getElementById('cg-card').scrollHeight, behavior: 'smooth' });
      }
    };

    const keyHandler = (e) => {
      if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', keyHandler); resolve('block'); }
    };
    document.addEventListener('keydown', keyHandler);
  });
}

  // ─── HTML escape helper ───────────────────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ─── AGGRESSIVE INTERCEPTOR ────────────────────────────────────────────────
  function startGuardian() {
    let _eth = window.ethereum;
    Object.defineProperty(window, 'ethereum', {
      get() { return _eth; },
      set(val) {
        _eth = val;
        if (val) patchProvider(val);
      },
      configurable: true
    });

    if (window.ethereum) patchProvider(window.ethereum);

    const obs = new MutationObserver(() => {
      if (window.ethereum && !window.ethereum.__chainGuardianPatched) {
        patchProvider(window.ethereum);
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  startGuardian();
})();