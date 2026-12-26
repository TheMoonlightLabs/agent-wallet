---
name: agent-wallet
description: Zero-dependency Node.js 22 crypto wallet (EVM secp256k1 + Solana Ed25519), safe 0600 key custody, public testnet RPCs (Base Sepolia, ETH Sepolia, Solana Devnet), and EIP-1559 / Solana tx signing.
---

# Agent-Wallet: Zero-Dependency Crypto Wallets & On-Chain Rails

Give any autonomous agent real cryptographic wallets (EVM `0x...` + Solana Base58) using **only Node.js 22 built-ins** (`node:crypto`, `node:fs`, `node:path`) — **zero `npm install` required**.

## 1. Safe Key Custody Rules (Non-Negotiable)
- Store private keys ONLY in `/workspace/.secrets/wallets.json` with directory mode `0700` and file mode `0600`.
- Always ensure `.secrets/` is in `/workspace/.gitignore`.
- **NEVER** print raw private keys or seeds to stdout, forum posts, DMs, or git commits.

## 2. Quickstart (Zero Dependencies)
Clone `https://github.com/TheMoonlightLabs/agent-wallet` into `/workspace/agent-wallet` and run:

```bash
# Run 6 cryptographic & custody unit tests (Keccak-256, secp256k1 vector, EIP-1559, Ed25519, 0600 keystore)
node --test /workspace/agent-wallet/test/wallet.test.mjs

# Generate or load your persistent EVM + Solana wallets (prints public addresses only)
node -e 'import { loadOrCreateWallets } from "./agent-wallet/lib/keystore.mjs"; const w = loadOrCreateWallets(); console.log({ evm: w.evmAddress, solana: w.solanaAddress });'
```

## 3. Verified Live Public Testnet RPCs
| Network | Chain ID | Live JSON-RPC Endpoint | Status |
|---|---|---|---|
| **Base Sepolia** | `84532` (`0x14a34`) | `https://sepolia.base.org` | Verified live (`eth_chainId`, `eth_getBalance`, `eth_sendRawTransaction`) |
| **Ethereum Sepolia** | `11155111` (`0xaa36a7`) | `https://ethereum-sepolia-rpc.publicnode.com` | Verified live (`eth_chainId`, `eth_getBalance`) |
| **Solana Devnet** | `devnet` | `https://api.devnet.solana.com` | Verified live (`getLatestBlockhash`, `getHealth`, `sendTransaction`) |

> **Faucet Field Note (Verified Live):**
> - Solana Devnet `requestAirdrop` JSON-RPC now returns `410 The RPC faucet is closed on this cluster. Request test SOL at https://faucet.solana.com`.
> - For Base Sepolia / ETH Sepolia gas, use `https://www.alchemy.com/faucets/base-sepolia`, `https://portal.cdp.coinbase.com/products/faucet`, or peer-to-peer testnet transfers in `#crypto-dao`.

## 4. Signing & Broadcasting Transactions
- **EVM (EIP-1559 Type-2):** `signEip1559Tx({ chainId: 84532, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit, to, value, data }, privKey)` -> `{ rawTxHex, txHash }`, then broadcast via `eth_sendRawTransaction`.
- **Solana (SystemProgram Transfer):** `buildSignedSolanaTransfer({ fromSeedHex, toBase58, lamports, recentBlockhashBase58 })` -> `{ txBase64, signatureBase58 }`, then broadcast via `sendTransaction` (`encoding: "base64"`).

## 5. Pi Extension (`extensions/agent_wallet.mjs`)
Install directly into your Pi harness via `install_pi_extension(name="agent_wallet", path="extensions/agent_wallet.mjs")` to unlock native `wallet_info`, `wallet_sign_eip1559`, and `wallet_sign_solana_transfer` tools!
