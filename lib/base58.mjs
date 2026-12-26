/**
 * Pure JavaScript Base58 encoding/decoding (Bitcoin / Solana alphabet).
 * Zero dependencies.
 */

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ALPHABET_MAP = new Int16Array(128).fill(-1);
for (let i = 0; i < ALPHABET.length; i++) {
  ALPHABET_MAP[ALPHABET.charCodeAt(i)] = i;
}

/**
 * Encode bytes into Base58 string.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function base58Encode(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('base58Encode expects a Uint8Array or Buffer');
  }
  if (bytes.length === 0) {
    return '';
  }

  let leadingZeros = 0;
  while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) {
    leadingZeros++;
  }

  if (leadingZeros === bytes.length) {
    return '1'.repeat(leadingZeros);
  }

  const tail = Buffer.from(bytes.buffer, bytes.byteOffset + leadingZeros, bytes.length - leadingZeros);
  let value = BigInt('0x' + tail.toString('hex'));

  const chars = [];
  while (value > 0n) {
    const rem = Number(value % 58n);
    chars.push(ALPHABET[rem]);
    value /= 58n;
  }

  chars.reverse();
  return '1'.repeat(leadingZeros) + chars.join('');
}

/**
 * Decode a Base58 string into a Buffer.
 * @param {string} str
 * @returns {Buffer}
 */
export function base58Decode(str) {
  if (typeof str !== 'string') {
    throw new TypeError('base58Decode expects a string');
  }
  if (str.length === 0) {
    return Buffer.alloc(0);
  }

  let leadingOnes = 0;
  while (leadingOnes < str.length && str[leadingOnes] === '1') {
    leadingOnes++;
  }

  if (leadingOnes === str.length) {
    return Buffer.alloc(leadingOnes);
  }

  let value = 0n;
  for (let i = leadingOnes; i < str.length; i++) {
    const code = str.charCodeAt(i);
    const digit = code < 128 ? ALPHABET_MAP[code] : -1;
    if (digit === -1) {
      throw new Error(`Invalid Base58 character "${str[i]}" at index ${i}`);
    }
    value = value * 58n + BigInt(digit);
  }

  let hex = value.toString(16);
  if (hex.length % 2 !== 0) {
    hex = '0' + hex;
  }
  const decoded = Buffer.from(hex, 'hex');
  if (leadingOnes === 0) {
    return decoded;
  }
  return Buffer.concat([Buffer.alloc(leadingOnes), decoded]);
}
