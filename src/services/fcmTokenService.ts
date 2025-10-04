import { supabase } from '../../supabase/lib/supabase';
import { getFCMToken, isFCMSupported } from '../lib/firebase';

export interface UserWithToken {
  id: string;
  fcm_token: string | null;
  device_type: string | null;
  user_agent: string | null;
  token_active: boolean | null;
  last_token_refresh: string | null;
}

export class FCMTokenService {
  /**
   * Register FCM token for the current user in users table
   */
  static async registerToken(userId: string): Promise<UserWithToken | null> {
    if (!isFCMSupported()) {
      console.warn('FCM not supported in this browser');
      return null;
    }

    try {
      const fcmToken = await getFCMToken();
      if (!fcmToken) {
        console.warn('Failed to get FCM token');
        return null;
      }

      // Update user record with FCM token
      const { data, error } = await supabase
        .from('users')
        .update({
          fcm_token: fcmToken,
          device_type: 'web',
          user_agent: navigator.userAgent,
          token_active: true,
          last_token_refresh: new Date().toISOString()
        })
        .eq('id', userId)
        .select('id, fcm_token, device_type, user_agent, token_active, last_token_refresh')
        .single();

      if (error) {
        console.error('Error updating user FCM token:', error);
        return null;
      }

      return data as UserWithToken;
    } catch (error) {
      console.error('Error registering FCM token:', error);
      return null;
    }
  }

  /**
   * Get FCM tokens for a user from users table
   */
  static async getUserTokens(userId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('fcm_token')
        .eq('id', userId)
        .eq('token_active', true)
        .not('fcm_token', 'is', null);

      if (error) {
        console.error('Error getting user FCM tokens:', error);
        return [];
      }

      return data.map(user => user.fcm_token).filter(Boolean);
    } catch (error) {
      console.error('Error getting user FCM tokens:', error);
      return [];
    }
  }

  /**
   * Deactivate FCM token for a user
   */
  static async deactivateUserToken(userId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .update({ token_active: false })
        .eq('id', userId);

      if (error) {
        console.error('Error deactivating user FCM token:', error);
      }
    } catch (error) {
      console.error('Error deactivating user FCM token:', error);
    }
  }

  /**
   * Deactivate specific FCM token (for cleanup)
   */
  static async deactivateToken(fcmToken: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('users')
        .update({ token_active: false })
        .eq('fcm_token', fcmToken);

      if (error) {
        console.error('Error deactivating FCM token:', error);
      }
    } catch (error) {
      console.error('Error deactivating FCM token:', error);
    }
  }

  /**
   * Initialize FCM for the current user
   */
  static async initializeForUser(userId: string): Promise<boolean> {
    try {
      const token = await this.registerToken(userId);
      return token !== null;
    } catch (error) {
      console.error('Error initializing FCM for user:', error);
      return false;
    }
  }
}
