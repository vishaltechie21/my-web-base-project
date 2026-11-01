import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';

/**
 * Google Sign-In Service
 * Handles Google authentication for the ERP app
 */

export interface GoogleUserInfo {
  idToken: string | null;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
}

/**
 * Configure Google Sign-In
 * Call this once when the app starts (e.g., in App.tsx or root layout)
 */
export const configureGoogleSignIn = () => {
  try {
    const webClientId = Constants.expoConfig?.extra?.googleWebClientId ||
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

    if (!webClientId) {
      console.warn('⚠️ Google Web Client ID not configured. Google Sign-In will not work.');
      console.warn('⚠️ Please set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in your .env file');
      return;
    }

    console.log('🔧 [Google Config] Configuring Google Sign-In...');
    console.log('🔧 [Google Config] Web Client ID:', webClientId.substring(0, 20) + '...');

    GoogleSignin.configure({
      webClientId, // From Google Cloud Console (Web application type)
      offlineAccess: true, // To get refresh token
      forceCodeForRefreshToken: true,
    });

    console.log('✅ Google Sign-In configured successfully');
    console.log('📋 [Google Config] Configuration details:');
    console.log('   - webClientId: Set ✓');
    console.log('   - offlineAccess: true');
    console.log('   - forceCodeForRefreshToken: true');
  } catch (error) {
    console.error('❌ Error configuring Google Sign-In:', error);
  }
};

/**
 * Sign in with Google
 * @returns User info with id, name, and email only
 */
export const signInWithGoogle = async (): Promise<GoogleUserInfo> => {
  try {
    console.log('🔵 [Google Sign-In] Checking Google Play Services...');

    // Check if Google Play Services are available (Android only)
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    console.log('✅ [Google Sign-In] Google Play Services available');
    console.log('🔵 [Google Sign-In] Initiating sign-in flow...');

    // Sign in
    const response = await GoogleSignin.signIn();

    console.log('📥 [Google Sign-In] Response received, type:', response.type);

    // Check if sign-in was successful
    if (response.type !== 'success') {
      console.error('❌ [Google Sign-In] Sign-in failed, response type:', response.type);
      throw new Error('Sign in was cancelled or failed');
    }

    const { data } = response;

    console.log('✅ [Google Sign-In] Sign-in successful!');
    console.log('📧 [Google Sign-In] Email:', data.user.email);
    console.log('👤 [Google Sign-In] Name:', data.user.name);
    console.log('🔐 [Google Sign-In] ID Token present:', !!data.idToken);

    // Return only the required fields
    return {
      idToken: data.idToken ?? null,
      user: {
        id: data.user.id,
        name: data.user.name ?? null,
        email: data.user.email,
      },
    };
  } catch (error: any) {
    console.error('❌ [Google Sign-In] Error occurred:', error);
    console.error('❌ [Google Sign-In] Error code:', error.code);
    console.error('❌ [Google Sign-In] Error message:', error.message);

    if (error.code === statusCodes.SIGN_IN_CANCELLED) {
      throw new Error('Sign in was cancelled');
    } else if (error.code === statusCodes.IN_PROGRESS) {
      throw new Error('Sign in is already in progress');
    } else if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Google Play Services not available or outdated');
    } else if (error.message?.includes('DEVELOPER_ERROR')) {
      console.error('❌ [Google Sign-In] DEVELOPER_ERROR detected!');
      console.error('❌ [Google Sign-In] This usually means:');
      console.error('   1. SHA-1 fingerprint not added to Google Cloud Console');
      console.error('   2. Package name mismatch (should be: com.anonymous.ERP)');
      console.error('   3. Wrong OAuth Client ID configured');
      console.error('');
      console.error('🔧 [Google Sign-In] Your SHA-1 fingerprint should be:');
      console.error('   SHA1: 5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25');
      console.error('');
      console.error('🔧 [Google Sign-In] Your package name should be:');
      console.error('   Package: com.anonymous.ERP');
      console.error('');
      console.error('📋 [Google Sign-In] Steps to fix:');
      console.error('   1. Go to: https://console.cloud.google.com');
      console.error('   2. Select your project (Vishrayerp)');
      console.error('   3. Go to: APIs & Services → Credentials');
      console.error('   4. Find your Android OAuth 2.0 Client ID');
      console.error('   5. Edit it and verify SHA-1 and package name match above');

      throw new Error('DEVELOPER_ERROR: Google Sign-In not configured correctly. Check console logs for details.');
    } else {
      console.error('Google Sign-In Error:', error);
      throw new Error(error.message || 'Failed to sign in with Google');
    }
  }
};

/**
 * Sign out from Google
 */
export const signOutFromGoogle = async (): Promise<void> => {
  try {
    await GoogleSignin.signOut();
    console.log('✅ Signed out from Google');
  } catch (error) {
    console.error('❌ Error signing out from Google:', error);
    throw error;
  }
};

/**
 * Check if user is signed in with Google
 */
export const isSignedInWithGoogle = async (): Promise<boolean> => {
  try {
    const isSignedIn = await GoogleSignin.hasPreviousSignIn();
    return isSignedIn;
  } catch (error) {
    console.error('❌ Error checking Google sign-in status:', error);
    return false;
  }
};

/**
 * Get current Google user info
 */
export const getCurrentGoogleUser = async (): Promise<GoogleUserInfo | null> => {
  try {
    const response = await GoogleSignin.signInSilently();

    if (response.type !== 'success') {
      return null;
    }

    const { data } = response;

    return {
      idToken: data.idToken ?? null,
      user: {
        id: data.user.id,
        name: data.user.name ?? null,
        email: data.user.email,
      },
    };
  } catch (error) {
    console.error('❌ Error getting current Google user:', error);
    return null;
  }
};

/**
 * Revoke Google access (complete sign out)
 */
export const revokeGoogleAccess = async (): Promise<void> => {
  try {
    await GoogleSignin.revokeAccess();
    console.log('✅ Google access revoked');
  } catch (error) {
    console.error('❌ Error revoking Google access:', error);
    throw error;
  }
};
