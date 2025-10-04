import { supabase } from '../../supabase/lib/supabase';
import { getFCMToken, isFCMSupported } from '../lib/firebase';

export interface NotificationWithToken {
  id: number;
  user_id: string;
  fcm_token: string | null;
  device_type: string | null;
  user_agent: string | null;
  token_active: boolean | null;
  created_at: string;
}

export class FCMTokenService {
  /**
   * Register FCM token for the current user by creating a notification entry
   */
  static async registerToken(userId: string): Promise<NotificationWithToken | null> {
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

      // Check if token already exists in notification table
      const { data: existingNotification } = await supabase
        .from('notification')
        .select('*')
        .eq('fcm_token', fcmToken)
        .eq('user_id', userId)
        .single();

      if (existingNotification) {
        // Update existing notification with token info
        const { data, error } = await supabase
          .from('notification')
          .update({
            token_active: true,
            user_agent: navigator.userAgent,
            device_type: 'web'
          })
          .eq('fcm_token', fcmToken)
          .eq('user_id', userId)
          .select()
          .single();

        if (error) {
          console.error('Error updating FCM token:', error);
          return null;
        }

        return data as NotificationWithToken;
      } else {
        // Create new notification entry with FCM token
        const { data, error } = await supabase
          .from('notification')
          .insert({
            user_id: userId,
            title: 'FCM Token Registration',
            body: 'FCM token registered for push notifications',
            type: 'system_alert',
            priority: 'low',
            channels: ['push'],
            fcm_token: fcmToken,
            device_type: 'web',
            user_agent: navigator.userAgent,
            token_active: true,
            metadata: {
              source: 'fcm_registration',
              timestamp: Date.now()
            }
          })
          .select()
          .single();

        if (error) {
          console.error('Error inserting FCM token:', error);
          return null;
        }

        return data as NotificationWithToken;
      }
    } catch (error) {
      console.error('Error registering FCM token:', error);
      return null;
    }
  }

  /**
   * Get FCM tokens for a user from notification table
   */
  static async getUserTokens(userId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('notification')
        .select('fcm_token')
        .eq('user_id', userId)
        .eq('token_active', true)
        .not('fcm_token', 'is', null);

      if (error) {
        console.error('Error getting user FCM tokens:', error);
        return [];
      }

      // Get unique tokens
      const uniqueTokens = [...new Set(data.map(n => n.fcm_token).filter(Boolean))];
      return uniqueTokens;
    } catch (error) {
      console.error('Error getting user FCM tokens:', error);
      return [];
    }
  }

  /**
   * Deactivate FCM token
   */
  static async deactivateToken(fcmToken: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('notification')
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
   * Deactivate all tokens for a user
   */
  static async deactivateAllUserTokens(userId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('notification')
        .update({ token_active: false })
        .eq('user_id', userId)
        .not('fcm_token', 'is', null);

      if (error) {
        console.error('Error deactivating all user FCM tokens:', error);
      }
    } catch (error) {
      console.error('Error deactivating all user FCM tokens:', error);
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
