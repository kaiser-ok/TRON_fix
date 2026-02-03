import bs58check from 'bs58check';
import { createHash } from 'crypto';
import { DecodedAddress } from '../types';

const BASE58_CHARS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const TRON_PREFIX = 0x41;
const TRON_ADDRESS_LENGTH = 34;

export function isBase58Char(ch: string): boolean {
  return BASE58_CHARS.includes(ch);
}

export function getBase58Chars(): string {
  return BASE58_CHARS;
}

export function isValidFormat(address: string): boolean {
  if (address.length !== TRON_ADDRESS_LENGTH) return false;
  if (!address.startsWith('T')) return false;
  for (const ch of address) {
    if (!BASE58_CHARS.includes(ch)) return false;
  }
  return true;
}

export function isValidChecksum(address: string): boolean {
  try {
    const decoded = bs58check.decode(address);
    return decoded[0] === TRON_PREFIX;
  } catch {
    return false;
  }
}

export function decodeAddress(address: string): DecodedAddress | null {
  try {
    // Manual decode without checksum verification for analysis
    const bytes = bs58Decode(address);
    if (bytes.length < 5) return null;
    const payload = bytes.slice(0, bytes.length - 4);
    const checksum = bytes.slice(bytes.length - 4);
    return {
      prefix: payload[0],
      payload: Buffer.from(payload.slice(1)),
      checksum: Buffer.from(checksum),
    };
  } catch {
    return null;
  }
}

export function hexToBase58(hex: string): string {
  const bytes = Buffer.from(hex, 'hex');
  return bs58check.encode(bytes);
}

export function base58ToHex(address: string): string {
  const decoded = bs58check.decode(address);
  return Buffer.from(decoded).toString('hex');
}

export function computeChecksum(payload: Buffer): Buffer {
  const first = createHash('sha256').update(payload).digest();
  const second = createHash('sha256').update(first).digest();
  return second.slice(0, 4);
}

export function rebuildAndVerifyChecksum(addressBytes: Uint8Array): boolean {
  if (addressBytes.length < 5) return false;
  const payload = Buffer.from(addressBytes.slice(0, addressBytes.length - 4));
  const existingChecksum = addressBytes.slice(addressBytes.length - 4);
  const computed = computeChecksum(payload);
  return computed[0] === existingChecksum[0]
    && computed[1] === existingChecksum[1]
    && computed[2] === existingChecksum[2]
    && computed[3] === existingChecksum[3];
}

// Raw Base58 decode (no checksum verification)
function bs58Decode(str: string): Uint8Array {
  const alphabet = BASE58_CHARS;
  const base = 58;

  let bytes: number[] = [0];
  for (const ch of str) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) throw new Error(`Invalid Base58 character: ${ch}`);
    let carry = idx;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * base;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }

  // Leading zeros
  for (const ch of str) {
    if (ch !== '1') break;
    bytes.push(0);
  }

  return new Uint8Array(bytes.reverse());
}
