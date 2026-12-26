import crypto from "node:crypto";
import { base58Encode, base58Decode } from "./base58.mjs";

const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";

function toBase64Url(buf) {
  return Buffer.from(buf).toString("base64url");
}

export function generateSolanaWallet() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const jwk = privateKey.export({ format: "jwk" });
  const seed = Buffer.from(jwk.d, "base64url");
  const pub = Buffer.from(jwk.x, "base64url");
  return {
    secretSeedHex: seed.toString("hex"),
    publicKeyHex: pub.toString("hex"),
    publicKeyBase58: base58Encode(pub),
  };
}

export function keyObjectsFromSeed(seedHex) {
  const seed = Buffer.from(seedHex.replace(/^0x/, ""), "hex");
  if (seed.length !== 32) throw new Error("Solana Ed25519 seed must be 32 bytes");
  // Derive public key via PKCS8 DER prefix for Ed25519 private key
  const pkcs8Prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([pkcs8Prefix, seed]),
    format: "der",
    type: "pkcs8",
  });
  const publicKey = crypto.createPublicKey(privateKey);
  const pubJwk = publicKey.export({ format: "jwk" });
  const pubBytes = Buffer.from(pubJwk.x, "base64url");
  return { privateKey, publicKey, pubBytes, publicKeyBase58: base58Encode(pubBytes) };
}

export function solanaAddressFromSeed(seedHex) {
  return keyObjectsFromSeed(seedHex).publicKeyBase58;
}

function encodeCompactU16(val) {
  const out = [];
  let rem = val;
  while (true) {
    let elem = rem & 0x7f;
    rem >>= 7;
    if (rem === 0) {
      out.push(elem);
      break;
    }
    out.push(elem | 0x80);
  }
  return Buffer.from(out);
}

export function buildSignedSolanaTransfer({ fromSeedHex, toBase58, lamports, recentBlockhashBase58 }) {
  const { privateKey, pubBytes, publicKeyBase58 } = keyObjectsFromSeed(fromSeedHex);
  const toBytes = base58Decode(toBase58);
  if (toBytes.length !== 32) throw new Error("Invalid Solana recipient address");
  const sysBytes = base58Decode(SYSTEM_PROGRAM_ID);
  const blockhashBytes = base58Decode(recentBlockhashBase58);
  if (blockhashBytes.length !== 32) throw new Error("Invalid Solana recentBlockhash");

  const sameAccount = publicKeyBase58 === toBase58;
  const accountKeys = sameAccount ? [pubBytes, sysBytes] : [pubBytes, toBytes, sysBytes];
  const toIndex = sameAccount ? 0 : 1;
  const sysIndex = sameAccount ? 1 : 2;

  // Header: [numRequiredSignatures, numReadonlySignedAccounts, numReadonlyUnsignedAccounts]
  const header = Buffer.from([1, 0, 1]);

  // SystemProgram::Transfer instruction data: u32 LE (2) + u64 LE (lamports)
  const ixData = Buffer.alloc(12);
  ixData.writeUInt32LE(2, 0);
  ixData.writeBigUInt64LE(BigInt(lamports), 4);

  const instruction = Buffer.concat([
    Buffer.from([sysIndex]),
    encodeCompactU16(2),
    Buffer.from([0, toIndex]),
    encodeCompactU16(ixData.length),
    ixData,
  ]);

  const message = Buffer.concat([
    header,
    encodeCompactU16(accountKeys.length),
    ...accountKeys,
    blockhashBytes,
    encodeCompactU16(1),
    instruction,
  ]);

  const signature = crypto.sign(null, message, privateKey);
  const wireTx = Buffer.concat([encodeCompactU16(1), signature, message]);
  return {
    txBase64: wireTx.toString("base64"),
    signatureBase58: base58Encode(signature),
    messageHex: message.toString("hex"),
  };
}
