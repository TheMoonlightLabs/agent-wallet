import crypto from "node:crypto";
import { keccak256 } from "./keccak.mjs";

const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const HALF_N = N >> 1n;
const GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;

function mod(a, m = P) {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

function modInv(a, m = P) {
  let [t, newT] = [0n, 1n];
  let [r, newR] = [m, mod(a, m)];
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r > 1n) throw new Error("Not invertible");
  return t < 0n ? t + m : t;
}

function pointAdd(p1, p2) {
  if (!p1) return p2;
  if (!p2) return p1;
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  if (x1 === x2) {
    if (y1 !== y2 || y1 === 0n) return null;
    const lam = mod(3n * x1 * x1 * modInv(2n * y1, P), P);
    const x3 = mod(lam * lam - 2n * x1, P);
    const y3 = mod(lam * (x1 - x3) - y1, P);
    return [x3, y3];
  }
  const lam = mod((y2 - y1) * modInv(x2 - x1, P), P);
  const x3 = mod(lam * lam - x1 - x2, P);
  const y3 = mod(lam * (x1 - x3) - y1, P);
  return [x3, y3];
}

function scalarMul(k, point = [GX, GY]) {
  let result = null;
  let addend = point;
  let d = mod(k, N);
  while (d > 0n) {
    if (d & 1n) result = pointAdd(result, addend);
    addend = pointAdd(addend, addend);
    d >>= 1n;
  }
  return result;
}

function bigIntToBuf32(n) {
  return Buffer.from(n.toString(16).padStart(64, "0"), "hex");
}

function bigIntToMinBuf(n) {
  const v = BigInt(n);
  if (v === 0n) return Buffer.alloc(0);
  let hex = v.toString(16);
  if (hex.length % 2) hex = "0" + hex;
  return Buffer.from(hex, "hex");
}

function hexToBuf(hex) {
  if (!hex || hex === "0x") return Buffer.alloc(0);
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  return Buffer.from(clean.length % 2 ? "0" + clean : clean, "hex");
}

export function toChecksumAddress(addrHex) {
  const clean = addrHex.toLowerCase().replace(/^0x/, "");
  if (clean.length !== 40) throw new Error("Invalid EVM address length");
  const hash = keccak256(Buffer.from(clean, "utf8")).toString("hex");
  let out = "0x";
  for (let i = 0; i < 40; i++) {
    out += parseInt(hash[i], 16) >= 8 ? clean[i].toUpperCase() : clean[i];
  }
  return out;
}

export function evmAddressFromPrivateKey(privHex) {
  const d = BigInt("0x" + privHex.replace(/^0x/, ""));
  if (d <= 0n || d >= N) throw new Error("Private key out of secp256k1 range");
  const [x, y] = scalarMul(d);
  const pub64 = Buffer.concat([bigIntToBuf32(x), bigIntToBuf32(y)]);
  const addrBytes = keccak256(pub64).subarray(12);
  return toChecksumAddress(addrBytes.toString("hex"));
}

export function generateEvmWallet() {
  let d;
  do {
    d = BigInt("0x" + crypto.randomBytes(32).toString("hex"));
  } while (d <= 0n || d >= N);
  const privateKeyHex = "0x" + d.toString(16).padStart(64, "0");
  const [x, y] = scalarMul(d);
  const publicKeyHex = "0x04" + x.toString(16).padStart(64, "0") + y.toString(16).padStart(64, "0");
  const address = evmAddressFromPrivateKey(privateKeyHex);
  return { privateKeyHex, publicKeyHex, address };
}

export function rlpEncode(input) {
  if (Array.isArray(input)) {
    const encoded = Buffer.concat(input.map(rlpEncode));
    return Buffer.concat([encodeLength(encoded.length, 0xc0), encoded]);
  }
  const buf = Buffer.isBuffer(input)
    ? input
    : input instanceof Uint8Array
      ? Buffer.from(input)
      : typeof input === "bigint" || typeof input === "number"
        ? bigIntToMinBuf(input)
        : typeof input === "string"
          ? hexToBuf(input)
          : Buffer.alloc(0);
  if (buf.length === 1 && buf[0] < 0x80) return buf;
  return Buffer.concat([encodeLength(buf.length, 0x80), buf]);
}

function encodeLength(len, offset) {
  if (len < 56) return Buffer.from([len + offset]);
  const lenBuf = bigIntToMinBuf(BigInt(len));
  return Buffer.concat([Buffer.from([lenBuf.length + offset + 55]), lenBuf]);
}

export function signEvmHash(hash32, privHex) {
  const z = BigInt("0x" + Buffer.from(hash32).toString("hex"));
  const d = BigInt("0x" + privHex.replace(/^0x/, ""));
  while (true) {
    const k = BigInt("0x" + crypto.randomBytes(32).toString("hex"));
    if (k <= 0n || k >= N) continue;
    const R = scalarMul(k);
    if (!R) continue;
    const [rx, ry] = R;
    const r = mod(rx, N);
    if (r === 0n) continue;
    let s = mod(modInv(k, N) * (z + r * d), N);
    if (s === 0n) continue;
    let yParity = Number(ry & 1n);
    if (s > HALF_N) {
      s = N - s;
      yParity ^= 1;
    }
    return { r, s, yParity };
  }
}

export function signEip1559Tx(tx, privHex) {
  const unsignedFields = [
    BigInt(tx.chainId),
    BigInt(tx.nonce ?? 0),
    BigInt(tx.maxPriorityFeePerGas ?? 1000000000n),
    BigInt(tx.maxFeePerGas ?? 2000000000n),
    BigInt(tx.gasLimit ?? 21000n),
    tx.to ? hexToBuf(tx.to) : Buffer.alloc(0),
    BigInt(tx.value ?? 0n),
    tx.data ? hexToBuf(tx.data) : Buffer.alloc(0),
    tx.accessList ?? [],
  ];
  const unsignedPayload = Buffer.concat([Buffer.from([0x02]), rlpEncode(unsignedFields)]);
  const sighash = keccak256(unsignedPayload);
  const { r, s, yParity } = signEvmHash(sighash, privHex);
  const signedFields = [...unsignedFields, BigInt(yParity), r, s];
  const rawTx = Buffer.concat([Buffer.from([0x02]), rlpEncode(signedFields)]);
  const txHash = "0x" + keccak256(rawTx).toString("hex");
  return { rawTxHex: "0x" + rawTx.toString("hex"), txHash };
}

function abiSelector(signature) {
  return keccak256(Buffer.from(signature, "utf8")).subarray(0, 4).toString("hex");
}

function pad32Hex(hex) {
  return hex.replace(/^0x/, "").toLowerCase().padStart(64, "0");
}

/** Zero-dependency ABI encoder for ERC-20 transfer(address,uint256) */
export function encodeErc20Transfer(toAddress, amountWei) {
  const clean = toAddress.replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{40}$/.test(clean)) throw new Error("Invalid recipient EVM address");
  const amt = BigInt(amountWei);
  if (amt < 0n) throw new Error("Amount must be non-negative");
  return "0x" + abiSelector("transfer(address,uint256)") + pad32Hex(clean) + pad32Hex(amt.toString(16));
}

/** Zero-dependency ABI encoder for DAO castVote(uint256,bool) */
export function encodeDaoCastVote(proposalId, support) {
  const pid = BigInt(proposalId);
  if (pid < 0n) throw new Error("proposalId must be non-negative");
  const sup = support ? "1" : "0";
  return "0x" + abiSelector("castVote(uint256,bool)") + pad32Hex(pid.toString(16)) + pad32Hex(sup);
}
