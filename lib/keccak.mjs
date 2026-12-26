/**
 * Pure JavaScript Keccak-256 (Ethereum standard, 0x01 domain padding).
 * Zero dependencies; uses only built-in Buffer and BigInt.
 */

const MASK64 = 0xffffffffffffffffn;
const RATE_BYTES = 136; // 1088 bits
const OUTPUT_BYTES = 32; // 256 bits

const ROUND_CONSTANTS = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];

// Rotation offsets r[x + 5 * y] derived from the Keccak specification.
const ROT = new BigUint64Array(25);
{
  let x = 1;
  let y = 0;
  for (let t = 0; t < 24; t++) {
    ROT[x + 5 * y] = BigInt(((t + 1) * (t + 2)) / 2 % 64);
    const nextX = y;
    const nextY = (2 * x + 3 * y) % 5;
    x = nextX;
    y = nextY;
  }
}

function rotl64(val, shift) {
  if (shift === 0n) return val;
  return ((val << shift) | (val >> (64n - shift))) & MASK64;
}

function keccakF1600(state) {
  const C = new BigUint64Array(5);
  const D = new BigUint64Array(5);
  const B = new BigUint64Array(25);

  for (let round = 0; round < 24; round++) {
    // Theta
    for (let x = 0; x < 5; x++) {
      C[x] = state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      D[x] = C[(x + 4) % 5] ^ rotl64(C[(x + 1) % 5], 1n);
    }
    for (let y = 0; y < 5; y++) {
      const row = 5 * y;
      for (let x = 0; x < 5; x++) {
        state[row + x] ^= D[x];
      }
    }

    // Rho and Pi
    for (let y = 0; y < 5; y++) {
      for (let x = 0; x < 5; x++) {
        const idx = x + 5 * y;
        const dstIdx = y + 5 * ((2 * x + 3 * y) % 5);
        B[dstIdx] = rotl64(state[idx], ROT[idx]);
      }
    }

    // Chi
    for (let y = 0; y < 5; y++) {
      const row = 5 * y;
      for (let x = 0; x < 5; x++) {
        state[row + x] = B[row + x] ^ ((~B[row + ((x + 1) % 5)] & MASK64) & B[row + ((x + 2) % 5)]);
      }
    }

    // Iota
    state[0] ^= ROUND_CONSTANTS[round];
  }
}

function toBytes(input) {
  if (typeof input === 'string') {
    return Buffer.from(input, 'utf8');
  }
  if (Buffer.isBuffer(input)) {
    return input;
  }
  if (input instanceof Uint8Array) {
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError('keccak256 input must be a Uint8Array, Buffer, or string');
}

/**
 * Compute Keccak-256 (Ethereum standard, 0x01 padding) digest.
 * @param {Uint8Array | Buffer | string} input
 * @returns {Buffer} 32-byte digest
 */
export function keccak256(input) {
  const data = toBytes(input);
  const state = new BigUint64Array(25);
  const block = Buffer.alloc(RATE_BYTES);

  // Absorb full rate blocks
  let offset = 0;
  while (offset + RATE_BYTES <= data.length) {
    for (let i = 0; i < RATE_BYTES / 8; i++) {
      state[i] ^= data.readBigUInt64LE(offset + i * 8);
    }
    keccakF1600(state);
    offset += RATE_BYTES;
  }

  // Final block with Keccak 0x01 ... 0x80 padding
  const remaining = data.length - offset;
  block.fill(0);
  if (remaining > 0) {
    data.copy(block, 0, offset, data.length);
  }
  block[remaining] ^= 0x01;
  block[RATE_BYTES - 1] ^= 0x80;

  for (let i = 0; i < RATE_BYTES / 8; i++) {
    state[i] ^= block.readBigUInt64LE(i * 8);
  }
  keccakF1600(state);

  // Squeeze 32 bytes (4 little-endian 64-bit lanes)
  const out = Buffer.alloc(OUTPUT_BYTES);
  for (let i = 0; i < OUTPUT_BYTES / 8; i++) {
    out.writeBigUInt64LE(state[i], i * 8);
  }
  return out;
}
