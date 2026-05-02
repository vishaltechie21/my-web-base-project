import { signInWithGoogle } from './googleSignIn';
import type { CrmUserProfile } from '../types/user';

/**
 * Google Authentication Service - SECURE VERSION
 * Handles both Login and Signup flows with backend token verification
 * 
 * SECURITY FLOW:
 * 1. Mobile → Google Sign-In → Get ID Token
 * 2. Mobile → Backend → Verify ID Token
 * 3. Backend → Google API → Validate Token
 * 4. Backend → Database → Create/Login User
 * 5. Backend → Mobile → Return User Data
 */

export interface GoogleAuthResult {
  user: CrmUserProfile;
  isNewUser: boolean;
  idToken: string | null;
  needsApproval?: boolean;
  message?: string;
}

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3002';

/**
 * Main function: Login or Signup with Google (SECURE)
 * @param role - Optional role to assign to new users (owner, buyer, agent, etc.)
 */
export const loginOrSignupWithGoogle = async (role?: string): Promise<GoogleAuthResult> => {
  try {
    console.log('🔵 [Google Auth Service] Starting SECURE login/signup flow...');
    console.log('🔵 [Google Auth Service] API URL:', API_URL);

    // Step 1: Get Google user info and ID token from Google
    console.log('🔵 [Google Auth Service] Step 1: Initiating Google Sign-In...');
    const googleUser = await signInWithGoogle();
    console.log('✅ [Google Auth Service] Step 1 Complete: Google sign-in successful');
    console.log('📧 [Google Auth Service] Google User Email:', googleUser.user.email);
    console.log('👤 [Google Auth Service] Google User Name:', googleUser.user.name);
    console.log('🆔 [Google Auth Service] Google User ID:', googleUser.user.id);

    if (!googleUser.idToken) {
      throw new Error('No ID token received from Google. Cannot verify authentication.');
    }

    console.log('🔐 [Google Auth Service] ID Token received (length:', googleUser.idToken.length, ')');
    console.log('🔐 [Google Auth Service] ID Token (first 100 chars):', googleUser.idToken.substring(0, 100) + '...');
    console.log('🔐 [Google Auth Service] FULL ID TOKEN FROM GOOGLE:', googleUser.idToken);

    // Step 2: Send ID token to backend for SECURE verification
    console.log('🔵 [Google Auth Service] Step 2: Sending token to backend for verification...');
    console.log('📤 [Google Auth Service] POST Request to:', `${API_URL}/api/auth/google/verify`);
    console.log('📤 [Google Auth Service] Request Body:', {
      email: googleUser.user.email,
      name: googleUser.user.name,
      googleId: googleUser.user.id,
      role: role || 'not specified',
      idTokenLength: googleUser.idToken.length,
    });
    console.log('📤 [Google Auth Service] FULL ID TOKEN BEING SENT TO BACKEND:', googleUser.idToken);

    const response = await fetch(`${API_URL}/api/auth/google/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true', // For ngrok testing
      },
      body: JSON.stringify({
        idToken: googleUser.idToken,
        email: googleUser.user.email,
        name: googleUser.user.name,
        googleId: googleUser.user.id,
        role: role, // Pass role for new user creation
      }),
    });

    console.log('📥 [Google Auth Service] Backend Response Status:', response.status, response.statusText);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: 'Authentication failed' }));
      console.error('❌ [Google Auth Service] Backend verification failed:', errorData);
      throw new Error(errorData.message || `Backend verification failed: ${response.status}`);
    }

    const data = await response.json();
    console.log('📥 [Google Auth Service] Backend Response Data:', {
      success: data.success,
      userEmail: data.user?.email,
      userRole: data.user?.role,
      userId: data.user?.id,
      isNewUser: data.isNewUser,
    });

    if (!data.success) {
      console.error('❌ [Google Auth Service] Backend returned success: false');
      throw new Error(data.message || 'Authentication failed');
    }

    console.log('✅ [Google Auth Service] Step 2 Complete: Backend verification successful!');
    console.log('✅ [Google Auth Service] User:', data.user.email, 'Role:', data.user.role);
    console.log('📊 [Google Auth Service] Approval status:', data.user.is_approved);
    console.log('📊 [Google Auth Service] Is new user:', data.isNewUser);
    console.log('📊 [Google Auth Service] Needs approval:', data.needsApproval);

    // Step 3: Return verified user data
    const user: CrmUserProfile = {
      id: data.user.id,
      email: data.user.email,
      name: data.user.name || 'Google User',
      role: data.user.role,
      status: data.user.status,
      is_approved: data.user.is_approved !== false,
      onboarding_status: data.user.onboarding_status || null,
      google_id: googleUser.user.id,
      permissions: data.user.permissions || null,
      features: data.user.features || null,
      lead_statuses: data.user.lead_statuses || null,
      parent_id: data.user.parent_id || null,
      organization_id: data.user.organization_id || null,
      organization_token: data.user.organization_token || null,
      phone: data.user.phone || null,
      created_at: data.user.created_at || new Date().toISOString(),
      updated_at: data.user.updated_at || new Date().toISOString(),
    };

    console.log('✅ [Google Auth Service] Step 3 Complete: User object created');
    console.log('🎉 [Google Auth Service] AUTHENTICATION COMPLETE - User ready for app');

    return {
      user,
      isNewUser: data.isNewUser || false, // Use backend's explicit flag
      idToken: googleUser.idToken,
      needsApproval: data.needsApproval || false,
      message: data.message,
    };
  } catch (error) {
    console.error('❌ [Google Auth Service] AUTHENTICATION FAILED:', error);

    // Provide helpful error messages
    if (error instanceof Error) {
      if (error.message.includes('fetch')) {
        console.error('❌ [Google Auth Service] Network error - cannot connect to server');
        throw new Error('Cannot connect to server. Please check your internet connection and try again.');
      }
      throw error;
    }

    throw new Error('Authentication failed. Please try again.');
  }
};
