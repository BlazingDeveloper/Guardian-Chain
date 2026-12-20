# ChainGuardian

**Warns you about a risky crypto transaction before you sign it.**

[![Tests](https://github.com/BlazingDeveloper/Guardian-Chain/actions/workflows/test.yml/badge.svg)](https://github.com/BlazingDeveloper/Guardian-Chain/actions/workflows/test.yml)

Wallets show you a contract address and some hex, then ask you to approve. ChainGuardian steps in first. It checks what the transaction would do, explains the risk in plain English and Hindi, and lets you block it.

![ChainGuardian popup showing a medium-risk approval](docs/popup.jpg)

> ChainGuardian runs on the Sepolia test network. It is a learning project, so don't rely on it to protect real funds.

## How it works

```mermaid
flowchart LR
  A[Website asks wallet<br/>to send a transaction] --> B[Extension<br/>intercepts it]
  B --> C[Risk API<br/>runs the checks]
  C --> D[Popup shows<br/>score and reasons]
  D -->|Continue| E[Wallet]
  D -->|Block| F[Rejected]
```

## The eight checks

| Check | What it looks for | Source |
|---|---|---|
| Approval | Unlimited access to your tokens, and who gets it | Transaction data |
| Bytecode | DELEGATECALL in unverified code, or self-destruct | Public RPC |
| Honeypot | Tokens you can't sell, and creators of earlier honeypots | GoPlus |
| Verification | Hidden source code | Etherscan |
| Static analysis | Known vulnerabilities | Slither |
| Simulation | Your tokens leaving with nothing coming back | Alchemy |
| Top holder | One wallet holding over half the supply | Moralis |
| Activity | Falling liquidity or very few users | Dune |

The first three need no API key. Known protocols and blocklisted addresses are recognised before any checks run.

## Design decisions

- **A check that didn't run never counts as a pass.** It is listed as unavailable. If the essential checks are missing, the result is "not fully checked" rather than "low risk".
- **Transaction data is decoded, not searched.** Looking for `ffff…` flags harmless calls and can't tell you who is being approved.
- **Bytecode is read one instruction at a time.** Otherwise an address that happens to contain the byte `f4` looks like a DELEGATECALL.
- **AI only writes the wording.** Fixed, tested rules decide the score, and everything works without an AI key.

## Run it

You need Node.js 20 or newer. For static analysis, also run `pip install slither-analyzer`.

```bash
cd backend
npm install
cp .env.example .env   # every key is optional
npm start
```

Then load the extension:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension` folder.

Run the tests with `npm test` in `backend`.

## Project layout

| Folder | Contents |
|---|---|
| `backend` | Risk API. Start with `scoring.js` for the rules and `checks.js` for the data sources |
| `extension` | Chrome extension (Manifest V3) |
| `contracts` | Example Solidity contracts, some deliberately unsafe |
| `demo-assets` | Page for trying the extension on Sepolia |
| `website` | Landing page |

## Known limits

- It checks `eth_sendTransaction` only. Signature-based approvals such as Permit are not covered yet.
- The extension shares the page with the website, so a site built to attack ChainGuardian could interfere with it.
- Slither runs only on contracts with a single source file.

## Next

- [ ] Check signature requests (`eth_signTypedData_v4`)
- [ ] Analyse contracts with several source files
- [ ] Deploy the API and support mainnet
