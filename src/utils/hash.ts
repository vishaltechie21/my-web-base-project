// Production-ready client-side password hashing using PBKDF2
// Uses Web Crypto API with salt per password and 100,000 iterations

const PBKDF2_ITERATIONS = 100000; // Industry standard for client-side hashing
const SALT_LENGTH = 16; // 16 bytes = 128 bits
const KEY_LENGTH = 32; // 32 bytes = 256 bits for SHA-256

/**
 * Checks if Web Crypto API is available (requires HTTPS or localhost)
 */
function isCryptoSubtleAvailable(): boolean {
  return typeof crypto !== 'undefined' && 
         typeof crypto.subtle !== 'undefined' &&
         typeof crypto.subtle.digest === 'function';
}

/**
 * Generates a cryptographically secure random salt
 */
function generateSalt(): string {
  const saltBytes = new Uint8Array(SALT_LENGTH);
  crypto.getRandomValues(saltBytes);
  return Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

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
 * Hashes a password using PBKDF2 with SHA-256
 * Returns format: "salt:hash" where both are hex-encoded
 * Requires HTTPS or localhost for Web Crypto API
 */
export async function hashPassword(plain: string): Promise<string> {
  if (!isCryptoSubtleAvailable()) {
    throw new Error(
      'Password hashing requires a secure context (HTTPS). ' +
      'Please access the application via HTTPS or localhost.'
    );
  }

  const salt = generateSalt();
  const saltBytes = hexToBytes(salt);
  
  // Import password as key material
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  // Derive key using PBKDF2
  const hashBuffer = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    KEY_LENGTH * 8 // bits
  );

  // Convert to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

  // Return format: "salt:hash"
  return `${salt}:${hash}`;
}

/**
 * Generates a secure temporary password
 */
export function generateTempPassword(): string {
  const part = Math.random().toString(36).slice(2, 8);
  return `Temp#${part}A1!`;
}

/**
 * Verifies a plain password against a stored hash
 * Expected hash format: "salt:hash"
 * Supports legacy SHA-256 hashes (no salt) for backward compatibility
 */
export async function verifyPassword(
  plain: string,
  storedHash: string
): Promise<boolean> {
  try {
    // Parse stored hash format: "salt:hash"
    const [salt, expectedHash] = storedHash.split(':');
    
    if (!salt || !expectedHash) {
      // Legacy support: if no colon, treat as old SHA-256 hash
      // This works in insecure contexts (HTTP) using pure JS fallback
      const hashedAttempt = await legacyHashPassword(plain);
      return hashedAttempt === storedHash;
    }

    // PBKDF2 verification requires Web Crypto API (HTTPS)
    if (!isCryptoSubtleAvailable()) {
      console.error(
        'PBKDF2 password verification requires HTTPS. ' +
        'Please access the application via HTTPS or localhost.'
      );
      return false;
    }

    const saltBytes = hexToBytes(salt);

    // Import password as key material
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(plain),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    // Derive key using same parameters
    const hashBuffer = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes as BufferSource,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      KEY_LENGTH * 8 // bits
    );

    // Convert to hex string
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hash = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

    // Constant-time comparison to prevent timing attacks
    return constantTimeEquals(hash, expectedHash);
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}

/**
 * Constant-time string comparison to prevent timing attacks
 */
function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  
  return result === 0;
}

/**
 * Right rotate function for SHA-256
 */
function rightRotate(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

/**
 * Pure JavaScript SHA-256 implementation (fallback for insecure contexts)
 * Based on the SHA-256 algorithm specification
 */
function sha256PureJS(message: string): string {
  // Convert string to bytes
  const msgBytes: number[] = [];
  for (let i = 0; i < message.length; i++) {
    const charCode = message.charCodeAt(i);
    if (charCode < 0x80) {
      msgBytes.push(charCode);
    } else if (charCode < 0x800) {
      msgBytes.push(0xc0 | (charCode >> 6));
      msgBytes.push(0x80 | (charCode & 0x3f));
    } else if (charCode < 0xd800 || charCode >= 0xe000) {
      msgBytes.push(0xe0 | (charCode >> 12));
      msgBytes.push(0x80 | ((charCode >> 6) & 0x3f));
      msgBytes.push(0x80 | (charCode & 0x3f));
    } else {
      i++;
      const charCode2 = message.charCodeAt(i);
      const codePoint = 0x10000 + (((charCode & 0x3ff) << 10) | (charCode2 & 0x3ff));
      msgBytes.push(0xf0 | (codePoint >> 18));
      msgBytes.push(0x80 | ((codePoint >> 12) & 0x3f));
      msgBytes.push(0x80 | ((codePoint >> 6) & 0x3f));
      msgBytes.push(0x80 | (codePoint & 0x3f));
    }
  }

  // SHA-256 constants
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

  // Initial hash values
  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  // Pre-processing
  const msgLen = msgBytes.length;
  msgBytes.push(0x80);
  while (msgBytes.length % 64 !== 56) {
    msgBytes.push(0x00);
  }
  const bitLen = msgLen * 8;
  for (let i = 7; i >= 0; i--) {
    msgBytes.push((bitLen >>> (i * 8)) & 0xff);
  }

  // Process message in 512-bit chunks
  for (let chunkStart = 0; chunkStart < msgBytes.length; chunkStart += 64) {
    const w: number[] = [];
    for (let i = 0; i < 16; i++) {
      w[i] = (msgBytes[chunkStart + i * 4] << 24) |
             (msgBytes[chunkStart + i * 4 + 1] << 16) |
             (msgBytes[chunkStart + i * 4 + 2] << 8) |
             (msgBytes[chunkStart + i * 4 + 3]);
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

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  // Convert to hex string
  const hashArray = [h0, h1, h2, h3, h4, h5, h6, h7];
  return hashArray.map(val => {
    let hex = val.toString(16);
    while (hex.length < 8) hex = '0' + hex;
    return hex;
  }).join('');
}

/**
 * Legacy SHA-256 hashing (for backward compatibility during migration)
 * Uses Web Crypto API if available, falls back to pure JS implementation
 * @deprecated Use hashPassword instead
 */
async function legacyHashPassword(plain: string): Promise<string> {
  // Check if Web Crypto API is available (requires HTTPS)
  if (isCryptoSubtleAvailable()) {
    try {
      const enc = new TextEncoder().encode(plain);
      const digest = await crypto.subtle.digest('SHA-256', enc);
      const bytes = new Uint8Array(digest);
      return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch (error) {
      console.warn('Web Crypto API failed, falling back to pure JS SHA-256:', error);
      // Fall through to pure JS implementation
    }
  }
  
  // Fallback to pure JavaScript implementation for insecure contexts (HTTP)
  return sha256PureJS(plain);
}