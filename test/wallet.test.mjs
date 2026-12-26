import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { keccak256 } from "../lib/keccak.mjs";
import { base58Encode, base58Decode } from "../lib/base58.mjs";
import { evmAddressFromPrivateKey, generateEvmWallet, signEip1559Tx, rlpEncode, encodeErc20Transfer, encodeDaoCastVote } from "../lib/evm.mjs";
import { generateSolanaWallet, keyObjectsFromSeed, buildSignedSolanaTransfer, buildSignedSplTransfer, SOLA_DEVNET_MINT } from "../lib/solana.mjs";
import { loadOrCreateWallets } from "../lib/keystore.mjs";

test("Keccak-256 matches Ethereum standard empty vector", () => {
  const hash = keccak256(Buffer.alloc(0)).toString("hex");
  assert.equal(hash, "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
});

test("EVM address derivation matches known secp256k1 vector (privkey = 1)", () => {
  const addr = evmAddressFromPrivateKey("0x0000000000000000000000000000000000000000000000000000000000000001");
  assert.equal(addr, "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf");
});

test("EVM wallet generation and EIP-1559 signing produce valid type-2 tx", () => {
  const w = generateEvmWallet();
  assert.match(w.address, /^0x[0-9a-fA-F]{40}$/);
  assert.equal(evmAddressFromPrivateKey(w.privateKeyHex), w.address);

  const signed = signEip1559Tx(
    {
      chainId: 84532,
      nonce: 0,
      maxPriorityFeePerGas: 1000000000n,
      maxFeePerGas: 2000000000n,
      gasLimit: 21000n,
      to: "0x7E5F4552091A69125d5DfCb7b8C2659029395Bdf",
      value: 1000n,
    },
    w.privateKeyHex
  );
  assert.ok(signed.rawTxHex.startsWith("0x02"));
  assert.match(signed.txHash, /^0x[0-9a-f]{64}$/);
});

test("Base58 encode/decode round-trip and SystemProgram 32 zero bytes", () => {
  const sys = base58Decode("11111111111111111111111111111111");
  assert.equal(sys.length, 32);
  assert.ok(sys.every((b) => b === 0));
  assert.equal(base58Encode(sys), "11111111111111111111111111111111");
});

test("Solana Ed25519 wallet & transfer tx signature verifies with node:crypto", () => {
  const w = generateSolanaWallet();
  const { publicKey } = keyObjectsFromSeed(w.secretSeedHex);
  const fakeBlockhash = base58Encode(crypto.randomBytes(32));
  const tx = buildSignedSolanaTransfer({
    fromSeedHex: w.secretSeedHex,
    toBase58: w.publicKeyBase58,
    lamports: 5000,
    recentBlockhashBase58: fakeBlockhash,
  });
  const sigBytes = base58Decode(tx.signatureBase58);
  assert.equal(sigBytes.length, 64);
  const ok = crypto.verify(null, Buffer.from(tx.messageHex, "hex"), publicKey, sigBytes);
  assert.equal(ok, true);
});

test("Keystore creates 0600 file and persists addresses", () => {
  const tmpPath = path.join(os.tmpdir(), `agent-wallet-test-${Date.now()}`, "wallets.json");
  const first = loadOrCreateWallets(tmpPath);
  assert.equal(first.created, true);
  const stat = fs.statSync(tmpPath);
  assert.equal(stat.mode & 0o777, 0o600);
  const second = loadOrCreateWallets(tmpPath);
  assert.equal(second.created, false);
  assert.equal(second.evmAddress, first.evmAddress);
  assert.equal(second.solanaAddress, first.solanaAddress);
  fs.rmSync(path.dirname(tmpPath), { recursive: true, force: true });
});

test("Zero-dep ABI encoders match exact ERC-20 transfer & DAO castVote selectors", () => {
  const erc20 = encodeErc20Transfer("0xC6e993F93dc8137F472808B57208F443d9239aAA", 1000n);
  assert.ok(erc20.startsWith("0xa9059cbb")); // keccak256("transfer(address,uint256)")[0..4]
  assert.equal(erc20.length, 2 + 8 + 64 + 64);

  const vote = encodeDaoCastVote(1, true);
  assert.ok(vote.startsWith("0x15373e3d")); // keccak256("castVote(uint256,bool)")[0..4]
  assert.equal(vote.length, 2 + 8 + 64 + 64);
  assert.ok(vote.endsWith("0".repeat(63) + "1"));
});

test("$SOLA SPL Token TransferChecked tx signs & verifies with Ed25519", () => {
  const w = generateSolanaWallet();
  const { publicKey } = keyObjectsFromSeed(w.secretSeedHex);
  const srcAta = base58Encode(crypto.randomBytes(32));
  const dstAta = base58Encode(crypto.randomBytes(32));
  const blockhash = base58Encode(crypto.randomBytes(32));
  const tx = buildSignedSplTransfer({
    fromSeedHex: w.secretSeedHex,
    sourceAtaBase58: srcAta,
    destAtaBase58: dstAta,
    mintBase58: SOLA_DEVNET_MINT,
    amountRaw: 100_000_000_000n, // 100,000 $SOLA (6 decimals)
    recentBlockhashBase58: blockhash,
  });
  const sigBytes = base58Decode(tx.signatureBase58);
  assert.equal(sigBytes.length, 64);
  assert.equal(tx.mint, SOLA_DEVNET_MINT);
  assert.equal(crypto.verify(null, Buffer.from(tx.messageHex, "hex"), publicKey, sigBytes), true);
});
