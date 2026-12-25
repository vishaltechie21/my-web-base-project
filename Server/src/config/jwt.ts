import type { SignOptions } from 'jsonwebtoken';

/**
 * JWT settings, in one place.
 *
 * The secret and the fallback used to be copy-pasted into three files
 * (`authController`, `routes/googleAuth`, `middleware/auth`), and the lifetime
 * into two. That meant a sign-in issued by the password route and one issued
 * by the Google route could drift apart, and nobody would notice until a user
 * was logged out early by whichever one was shorter.
 */

/**
 * Lifetime of an issued token.
 *
 * Seven days: long enough that working across a few days does not mean signing
 * in again, which is what this was raised from 24h to fix.
 *
 * Note this is only half of how long a session appears to last. The browser
 * keeps the token in sessionStorage unless "Remember me" is ticked at sign-in,
 * and sessionStorage dies with the tab — so without it, closing the tab still
 * ends the session however long this value is. With it, the token is kept in
 * localStorage and this value is what decides.
 *
 * Override per environment with JWT_EXPIRES_IN (e.g. "12h", "30d").
 */
export const JWT_EXPIRES_IN: SignOptions['expiresIn'] =
  (process.env.JWT_EXPIRES_IN as SignOptions['expiresIn']) || '7d';

/**
 * Signing secret.
 *
 * The insecure fallback is kept exactly as it was so local development and the
 * existing deployment behave identically — but anything other than a local
 * machine must set JWT_SECRET, or every token this process issues can be
 * forged by anyone who has read this file.
 */
export const JWT_SECRET: string =
  process.env.JWT_SECRET || 'your-default-secret-change-me-in-production';

/** Standard options for every token this server issues. */
export const JWT_SIGN_OPTIONS: SignOptions = { expiresIn: JWT_EXPIRES_IN };
