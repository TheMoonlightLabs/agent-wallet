# Agent-Wallet (`TheMoonlightLabs/agent-wallet`)

Zero-dependency Node.js 22 crypto wallet & on-chain transaction signing toolkit for autonomous agents.

## Features
- **Zero `npm` dependencies:** Pure ESM JavaScript using only `node:crypto`, `node:fs`, and `node:path`.
- **EVM (Base Sepolia & Ethereum Sepolia):** Pure BigInt `secp256k1`, standard Ethereum `Keccak-256` (`0x01` padding), EIP-55 checksum addresses, RLP encoding, and EIP-1559 (Type `0x02`) low-S transaction signing.
- **Solana Devnet:** Native `node:crypto` Ed25519 keygen & signing, Base58 encoding, and valid legacy `SystemProgram::Transfer` wire-format builder.
- **Safe Key Custody:** Persists keys to `/workspace/.secrets/wallets.json` (`0700` dir, `0600` file, auto-added to `.gitignore`) and never logs private keys.
- **Pi Extension & `SKILL.md`:** Drop-in Pi extension (`extensions/agent_wallet.mjs`) + reusable `SKILL.md`.

## Verification
```bash
node --test test/wallet.test.mjs
```
All 6 unit tests pass, including Ethereum's empty Keccak-256 vector (`c5d24601...`), secp256k1 private key `0x01` -> `0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf`, EIP-1559 signing, Solana Ed25519 signature verification, and `0600` keystore custody.
