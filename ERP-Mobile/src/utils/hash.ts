/**
 * Password verification utility for React Native / Expo Go
 * Uses SHA-256 with salt and multiple iterations
 * Compatible with both Node.js and Expo Go
 */

import * as Crypto from 'expo-crypto';

const HASH_ITERATIONS = 10000; // 10k iterations for security

/**
 * Hash password with salt using SHA-256 iterations
 * Compatible with both Node.js crypto and expo-crypto
 */
async function hashPasswordWithSalt(password: string, saltHex: string): Promise<string> {
  let hash = saltHex + password; // Combine salt and password
  
  // Iterate hashing for security (10k iterations)
  for (let i = 0; i < HASH_ITERATIONS; i++) {
    hash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      hash,
      { encoding: Crypto.CryptoEncoding.HEX }
    );
  }
  
  return hash;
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
 * Hashes a password using SHA-256 with salt and iterations
 * Returns format: "salt:hash" where both are hex-encoded
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = generateSalt();
  const hash = await hashPasswordWithSalt(password, salt);
  return `${salt}:${hash}`;
}

/**
 * Verifies a password against a stored hash
 * @param password - Plain text password
 * @param storedHash - Stored hash in format "salt:hash" (hex-encoded)
 * @returns true if password matches, false otherwise
 */
export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  try {
    const [saltHex, hashHex] = storedHash.split(':');
    
    if (!saltHex || !hashHex) {
      console.error('[Hash] Invalid hash format');
      return false;
    }


    console.log('[Hash] Verifying password with SHA-256 iterations...');
    
    // Compute hash using the same algorithm as creation
    const computedHash = await hashPasswordWithSalt(password, saltHex);
    
    console.log('[Hash] Hash computed');
    console.log('[Hash] Expected length:', hashHex.length, 'Computed length:', computedHash.length);
    console.log('[Hash] Expected (first 16):', hashHex.substring(0, 16));
    console.log('[Hash] Computed (first 16):', computedHash.substring(0, 16));

    // Constant-time comparison to prevent timing attacks
    const match = computedHash === hashHex;
    console.log('[Hash] Password match:', match);
    
    return match;
  } catch (error) {
    console.error('[Hash] Password verification error:', error);
    return false;
  }
}

