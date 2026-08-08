/**
 * Password verification utility for Mobile ERP (React Native / Expo)
 * Compatible with Web CRM PBKDF2 (SHA-256, 100k iterations), legacy SHA-256,
 * and Expo iterative SHA-256 hashes.
 */

import * as Crypto from 'expo-crypto';

const PBKDF2_ITERATIONS = 100000;
const EXPO_ITERATIONS = 10000;
const KEY_LENGTH = 32; // 32 bytes = 256 bits

/**
 * Converts hex string to Uint8Array
 */
function hexToBytes(hex: string): Uint8Array {
  const buffer = new ArrayBuffer(hex.length / 2);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

/**
 * Checks if Web Crypto API is available (Web or modern webview)
 */
function isWebCryptoAvailable(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined' &&
    typeof crypto.subtle.digest === 'function'
  );
}

/**
 * Pure JS SHA-256 implementation for PBKDF2 derivation fallback
 */
function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

function sha256Bytes(msgBytes: number[]): number[] {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

  const bytes = [...msgBytes];
  const msgLen = bytes.length;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0x00);
  const bitLen = msgLen * 8;
  for (let i = 7; i >= 0; i--) bytes.push((bitLen >>> (i * 8)) & 0xff);

  for (let chunkStart = 0; chunkStart < bytes.length; chunkStart += 64) {
    const w: number[] = [];
    for (let i = 0; i < 16; i++) {
      w[i] = (bytes[chunkStart + i * 4] << 24) |
             (bytes[chunkStart + i * 4 + 1] << 16) |
             (bytes[chunkStart + i * 4 + 2] << 8) |
             (bytes[chunkStart + i * 4 + 3]);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rightRotate(w[i - 15], 7) ^ rightRotate(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rightRotate(w[i - 2], 17) ^ rightRotate(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 64; i++) {
      const S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const result: number[] = [];
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach(val => {
    result.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
  });
  return result;
}

function hmacSha256(keyBytes: number[], msgBytes: number[]): number[] {
  let key = [...keyBytes];
  if (key.length > 64) key = sha256Bytes(key);
  while (key.length < 64) key.push(0);

  const ipad = key.map(b => b ^ 0x36);
  const opad = key.map(b => b ^ 0x5c);

  const innerHash = sha256Bytes([...ipad, ...msgBytes]);
  return sha256Bytes([...opad, ...innerHash]);
}

function pbkdf2HmacSha256JS(password: string, saltHex: string, iterations: number): string {
  const encoder = new Uint8Array(Array.from(password).map(c => c.charCodeAt(0)));
  const passwordBytes = Array.from(encoder);
  const saltBytes = Array.from(hexToBytes(saltHex));

  // T_1 calculation
  const initialMsg = [...saltBytes, 0, 0, 0, 1];
  let u = hmacSha256(passwordBytes, initialMsg);
  const t = [...u];

  for (let i = 1; i < iterations; i++) {
    u = hmacSha256(passwordBytes, u);
    for (let j = 0; j < 32; j++) {
      t[j] ^= u[j];
    }
  }

  return t.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Computes PBKDF2 (SHA-256, 100,000 iterations) hash
 */
async function computePbkdf2(password: string, saltHex: string): Promise<string> {
  if (isWebCryptoAvailable()) {
    try {
      const saltBytes = hexToBytes(saltHex);
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveBits']
      );

      const hashBuffer = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: saltBytes as BufferSource,
          iterations: PBKDF2_ITERATIONS,
          hash: 'SHA-256',
        },
        keyMaterial,
        KEY_LENGTH * 8
      );

      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      console.log('[Hash] Web Crypto PBKDF2 failed, falling back to pure JS:', e);
    }
  }

  return pbkdf2HmacSha256JS(password, saltHex, PBKDF2_ITERATIONS);
}

/**
 * Computes Expo 10k iterative SHA-256 hash
 */
async function computeExpoIterativeHash(password: string, saltHex: string): Promise<string> {
  let hash = saltHex + password;
  for (let i = 0; i < EXPO_ITERATIONS; i++) {
    hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      hash,
      { encoding: Crypto.CryptoEncoding.HEX }
    );
  }
  return hash;
}

/**
 * Computes single-pass SHA-256 hash
 */
async function computeSinglePassSha256(password: string): Promise<string> {
  return await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    password,
    { encoding: Crypto.CryptoEncoding.HEX }
  );
}

/**
 * Generates a cryptographically secure random salt
 */
export function generateSalt(length: number = 16): string {
  const randomBytes = Crypto.getRandomValues(new Uint8Array(length));
  return Array.from(randomBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hashes a password using PBKDF2 SHA-256 with 100k iterations
 * Format: "salt:hash"
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = generateSalt();
  const hash = await computePbkdf2(password, salt);
  return `${salt}:${hash}`;
}

/**
 * Verifies a plain text password against a stored hash string.
 * Supports:
 * 1. Web PBKDF2 (SHA-256, 100,000 iterations) format ("salt:hash" where hash is 64 hex chars)
 * 2. Expo iterative SHA-256 format ("salt:hash")
 * 3. Legacy single-pass SHA-256 format (no colon)
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  try {
    if (!storedHash) return false;

    const parts = storedHash.split(':');

    // Case 1: Legacy single-pass SHA-256 (no colon salt separator)
    if (parts.length === 1) {
      const computed = await computeSinglePassSha256(password);
      return computed.toLowerCase() === storedHash.toLowerCase();
    }

    const [saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;

    // Case 2: Web PBKDF2 (hash is 64 hex characters long)
    if (hashHex.length === 64) {
      console.log('[Hash] Attempting PBKDF2 100k verification...');
      const computedPbkdf2 = await computePbkdf2(password, saltHex);
      if (computedPbkdf2.toLowerCase() === hashHex.toLowerCase()) {
        console.log('[Hash] PBKDF2 match success!');
        return true;
      }
    }

    // Case 3: Expo 10k iterative hash fallback
    console.log('[Hash] Attempting Expo iterative verification...');
    const computedExpo = await computeExpoIterativeHash(password, saltHex);
    if (computedExpo.toLowerCase() === hashHex.toLowerCase()) {
      console.log('[Hash] Expo iterative match success!');
      return true;
    }

    return false;
  } catch (error) {
    console.error('[Hash] Password verification error:', error);
    return false;
  }
}
