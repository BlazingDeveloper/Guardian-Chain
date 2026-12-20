// Set these in your shell. Never commit a private key, even a testnet one.
const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY } = process.env;

export default {
  solidity: '0.8.20',
  networks: SEPOLIA_RPC_URL && DEPLOYER_PRIVATE_KEY
    ? { sepolia: { type: 'http', url: SEPOLIA_RPC_URL, accounts: [DEPLOYER_PRIVATE_KEY] } }
    : {},
};
