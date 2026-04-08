import axios from 'axios';

/**
 * Backend Google ID Token Verification Service
 * IMPORTANT: This should run on your backend, NOT in the mobile app
 */

interface GoogleTokenInfo {
  iss?: string; // Issuer (should be accounts.google.com)
  sub?: string; // User's Google ID
  azp?: string; // Authorized party (your client ID)
  aud?: string; // Audience (your client ID)
  user_id?: string; // Alternative to sub
  issued_to?: string; // Alternative to azp (v1 API)
  audience?: string; // Alternative to aud (v1 API)
  email: string;
  email_verified?: boolean | string;
  verified_email?: boolean | string; // Alternative field name
  name?: string;
  picture?: string;
  given_name?: string;
  family_name?: string;
  iat?: number; // Issued at
  exp?: number; // Expiration time
  expires_in?: number; // Alternative to exp
}

/**
 * Verify Google ID Token
 * This is the SECURE way to verify Google login on backend
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleTokenInfo> {
  try {
    console.log('🔵 [Backend] Verifying Google ID Token...');
    console.log('🔐 [Backend] Token length:', idToken.length);
    console.log('🔐 [Backend] Token (first 50 chars):', idToken.substring(0, 50) + '...');
    console.log('🔐 [Backend] FULL ID TOKEN FOR VERIFICATION:', idToken);

    // Method 1: Use Google's tokeninfo endpoint (simple but requires network call)
    console.log('📤 [Backend] Calling Google tokeninfo API...');
    const response = await axios.get(
      `https://www.googleapis.com/oauth2/v1/tokeninfo?id_token=${idToken}`
    );

    console.log('📥 [Backend] Google API Response Status:', response.status);
    console.log('📥 [Backend] Google API Response Data:', JSON.stringify(response.data, null, 2));

    const tokenInfo = response.data as GoogleTokenInfo;

    // Normalize field names (v1 API uses different names than v3)
    const normalizedToken = {
      ...tokenInfo,
      aud: tokenInfo.aud || tokenInfo.audience,
      azp: tokenInfo.azp || tokenInfo.issued_to,
      sub: tokenInfo.sub || tokenInfo.user_id,
      email_verified: tokenInfo.email_verified === true || tokenInfo.email_verified === 'true' ||
        tokenInfo.verified_email === true || tokenInfo.verified_email === 'true',
    };

    // Verify the token
    const expectedClientId = process.env.GOOGLE_WEB_CLIENT_ID || process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

    console.log('🔧 [Backend] Expected Client ID:', expectedClientId);
    console.log('🔧 [Backend] Token aud (audience):', normalizedToken.aud);
    console.log('🔧 [Backend] Token azp (authorized party):', normalizedToken.azp);

    if (!expectedClientId) {
      console.error('❌ [Backend] Google Client ID not configured on backend');
      console.error('❌ [Backend] Please set GOOGLE_WEB_CLIENT_ID or EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env');
      throw new Error('Google Client ID not configured on backend');
    }

    // Check if token is for your app
    if (normalizedToken.aud !== expectedClientId && normalizedToken.azp !== expectedClientId) {
      console.error('❌ [Backend] Token audience mismatch!');
      console.error('   Expected:', expectedClientId);
      console.error('   Got aud:', normalizedToken.aud);
      console.error('   Got azp:', normalizedToken.azp);
      throw new Error('Token audience mismatch - possible security breach');
    }

    // Check if email is verified
    if (!normalizedToken.email_verified) {
      console.error('❌ [Backend] Email not verified by Google');
      throw new Error('Email not verified by Google');
    }

    // Check expiration
    const now = Math.floor(Date.now() / 1000);
    const exp = normalizedToken.exp || (normalizedToken.expires_in ? now + normalizedToken.expires_in : 0);
    if (exp && exp < now) {
      console.error('❌ [Backend] Token has expired');
      console.error('   Token exp:', exp);
      console.error('   Current time:', now);
      throw new Error('Token has expired');
    }

    console.log('✅ [Backend] Token verified successfully:', normalizedToken.email);
    return normalizedToken as GoogleTokenInfo;
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error('❌ [Backend] Token verification failed:', errorMessage);
    
    if (axios.isAxiosError(error) && error.response) {
      console.error('❌ [Backend] Google API Error Response:', error.response.data);
      console.error('❌ [Backend] Google API Error Status:', error.response.status);
    }
    throw new Error('Invalid Google ID Token');
  }
}

/**
 * Alternative: Verify using google-auth-library (more secure, offline verification)
 * Install: npm install google-auth-library
 */
export async function verifyGoogleIdTokenOffline(idToken: string): Promise<GoogleTokenInfo> {
  try {
    // Uncomment this if you install google-auth-library
    /*
    const { OAuth2Client } = require('google-auth-library');
    const client = new OAuth2Client(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);

    const ticket = await client.verifyIdToken({
      idToken: idToken,
      audience: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    
    if (!payload) {
      throw new Error('Invalid token payload');
    }

    return payload as GoogleTokenInfo;
    */

    // For now, use the online method
    return await verifyGoogleIdToken(idToken);
  } catch (error) {
    console.error('[Backend] Offline verification failed:', error);
    throw error;
  }
}

/**
 * Backend endpoint example for Google login
 */
export async function handleGoogleLoginBackend(idToken: string, email: string) {
  try {
    // Step 1: Verify the token
    const tokenInfo = await verifyGoogleIdToken(idToken);

    // Step 2: Check if email matches
    if (tokenInfo.email !== email) {
      throw new Error('Email mismatch - security violation');
    }

    // Step 3: Check/Create user in database
    // (Your existing database logic here)

    // Step 4: Generate your own JWT token for the user
    // (Your JWT generation logic here)

    console.log('[Backend] Google login successful for:', email);
    return {
      success: true,
      user: {
        email: tokenInfo.email,
        name: tokenInfo.name,
        google_id: tokenInfo.sub,
      },
    };
  } catch (error) {
    console.error('[Backend] Google login failed:', error);
    throw error;
  }
}
