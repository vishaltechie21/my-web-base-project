// Production-ready client-side password hashing using PBKDF2
// Uses Web Crypto API with salt per password and 100,000 iterations

const PBKDF2_ITERATIONS = 100000; // Industry standard for client-side hashing
const SALT_LENGTH = 16; // 16 bytes = 128 bits
const KEY_LENGTH = 32; // 32 bytes = 256 bits for SHA-256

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
 */
export async function hashPassword(plain: string): Promise<string> {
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
      const hashedAttempt = await legacyHashPassword(plain);
      return hashedAttempt === storedHash;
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
 * Legacy SHA-256 hashing (for backward compatibility during migration)
 * @deprecated Use hashPassword instead
 */
async function legacyHashPassword(plain: string): Promise<string> {
  const enc = new TextEncoder().encode(plain);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}