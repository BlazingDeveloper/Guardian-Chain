import 'dotenv/config';
import { createApp } from './app.js';

const PORT = process.env.PORT || 3000;
const KEYS = ['ALCHEMY_KEY', 'ETHERSCAN_KEY', 'MORALIS_KEY', 'DUNE_KEY', 'GEMINI_KEY'];

createApp().listen(PORT, () => {
  console.log(`ChainGuardian API running on port ${PORT}`);
  const missing = KEYS.filter((k) => !process.env[k]);
  if (missing.length) console.log(`Some checks will be reported as unavailable. Missing: ${missing.join(', ')}`);
});
