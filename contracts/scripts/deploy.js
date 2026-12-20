// Usage: node scripts/deploy.js CleanToken
import fs from 'fs';
import { ethers } from 'ethers';

const { SEPOLIA_RPC_URL, DEPLOYER_PRIVATE_KEY } = process.env;
const name = process.argv[2];
const CONTRACTS = ['CleanToken', 'RugToken', 'MaliciousContract', 'IntentLog'];

if (!CONTRACTS.includes(name)) throw new Error(`Choose a contract: ${CONTRACTS.join(', ')}`);
if (!SEPOLIA_RPC_URL || !DEPLOYER_PRIVATE_KEY) throw new Error('Set SEPOLIA_RPC_URL and DEPLOYER_PRIVATE_KEY');

const wallet = new ethers.Wallet(DEPLOYER_PRIVATE_KEY, new ethers.JsonRpcProvider(SEPOLIA_RPC_URL));
const { abi, bytecode } = JSON.parse(fs.readFileSync(`./artifacts/contracts/${name}.sol/${name}.json`));
const args = name === 'IntentLog' ? [wallet.address] : [];

const contract = await new ethers.ContractFactory(abi, bytecode, wallet).deploy(...args);
await contract.waitForDeployment();
console.log(`${name} deployed to ${await contract.getAddress()}`);
