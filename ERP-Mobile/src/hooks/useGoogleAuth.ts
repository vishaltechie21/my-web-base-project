import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loginOrSignupWithGoogle } from '../services/googleAuthService';
import { signOutFromGoogle } from '../services/googleSignIn';
import type { CrmUserProfile } from '../types/user';

const USER_SESSION_KEY = 'user_session';
const SESSION_EXPIRY_DAYS = 30;

/**
 * Custom hook for Google Authentication
 * Handles login, signup, and session management
 */
export function useGoogleAuth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleAuth = async (role?: string): Promise<{ user: CrmUserProfile | null; isNewUser: boolean; needsApproval: boolean; message?: string }> => {
    try {
      setLoading(true);
      setError(null);

      console.log('🔵 [useGoogleAuth] Starting authentication with role:', role || 'default');

      // Call the main auth service with optional role
      const result = await loginOrSignupWithGoogle(role);

      console.log('✅ [useGoogleAuth] Auth successful:', {
        email: result.user.email,
        name: result.user.name,
        isNewUser: result.isNewUser,
        role: result.user.role,
        userId: result.user.id,
        needsApproval: result.needsApproval,
      });

      // Only store session if user is approved or doesn't need approval
      if (!result.needsApproval) {
        // Store session
        const now = new Date();
        const expiry = new Date(now.getTime() + (SESSION_EXPIRY_DAYS * 24 * 60 * 60 * 1000));

        const session = {
          user_id: result.user.id,
          email: result.user.email,
          timestamp: now.toISOString(),
          expiry: expiry.toISOString(),
          google_id: result.user.google_id,
          is_new_user: result.isNewUser,
        };

        console.log('💾 [useGoogleAuth] Storing session in AsyncStorage');
        await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(session));
        console.log('✅ [useGoogleAuth] Session stored successfully');
      } else {
        console.log('⚠️ [useGoogleAuth] User needs approval - not storing session');
      }

      return {
        user: result.user,
        isNewUser: result.isNewUser,
        needsApproval: result.needsApproval || false,
        message: result.message,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Authentication failed';
      setError(errorMessage);
      console.error('❌ [useGoogleAuth] Error:', errorMessage, err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      setLoading(true);

      // Sign out from Google
      await signOutFromGoogle();

      // Clear session
      await AsyncStorage.removeItem(USER_SESSION_KEY);

      setError(null);
      console.log('[useGoogleAuth] Logout successful');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Logout failed';
      setError(errorMessage);
      console.error('[useGoogleAuth] Logout error:', errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const clearError = () => setError(null);

  return {
    handleGoogleAuth,
    logout,
    loading,
    error,
    clearError,
  };
}
