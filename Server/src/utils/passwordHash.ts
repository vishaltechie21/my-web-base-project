import * as crypto from 'crypto';

// Production-ready PBKDF2 password hashing
// Matches client-side implementation in src/utils/hash.ts
const PBKDF2_ITERATIONS = 100000; // Industry standard
const SALT_LENGTH = 16; // 16 bytes = 128 bits
const KEY_LENGTH = 32; // 32 bytes = 256 bits for SHA-256

/**
 * Generates a cryptographically secure random salt
 */
function generateSalt(): string {
  return crypto.randomBytes(SALT_LENGTH).toString('hex');
}

/**
 * Hashes a password using PBKDF2 with SHA-256
 * Returns format: "salt:hash" where both are hex-encoded
 * Matches the client-side implementation in src/utils/hash.ts
 */
export function hashPassword(plain: string): string {
  const salt = generateSalt();
  const hash = crypto.pbkdf2Sync(
    plain,
    Buffer.from(salt, 'hex'),
    PBKDF2_ITERATIONS,
    KEY_LENGTH,
    'sha256'
  );
  const hashHex = hash.toString('hex');
  
  // Return format: "salt:hash"
  return `${salt}:${hashHex}`;
}

/**
 * Verifies a plain password against a stored hash
 * Expected hash format: "salt:hash"
 */
export function verifyPassword(plain: string, storedHash: string): boolean {
  try {
    // Parse stored hash format: "salt:hash"
    const [salt, expectedHash] = storedHash.split(':');
    
    if (!salt || !expectedHash) {
      // Legacy support: if no colon, treat as old SHA-256 hash
      const legacyHash = crypto.createHash('sha256').update(plain).digest('hex');
      return legacyHash === storedHash;
    }

    // Derive hash using same parameters
    const hash = crypto.pbkdf2Sync(
      plain,
      Buffer.from(salt, 'hex'),
      PBKDF2_ITERATIONS,
      KEY_LENGTH,
      'sha256'
    );
    const hashHex = hash.toString('hex');

    // Constant-time comparison to prevent timing attacks
    return crypto.timingSafeEqual(
      Buffer.from(hashHex, 'hex'),
      Buffer.from(expectedHash, 'hex')
    );
  } catch (error) {
    console.error('Password verification error:', error);
    return false;
  }
}

/**
 * Generates a secure temporary password
 */
export function generateTempPassword(): string {
  const part = crypto.randomBytes(4).toString('hex').slice(0, 6);
  return `Temp#${part}A1!`;
}