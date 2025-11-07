import { supabase } from '../../supabase/lib/supabase';
import type { Notification, CreateNotificationRequest } from '../types/notification';
import { API_BASE_URL } from '../../src/api';

export class NotificationService {
  /**
   * Create a new notification entry in the database
   * This will automatically trigger push notifications
   */
  static async createNotification(request: CreateNotificationRequest): Promise<Notification> {
    try {
      // Validate required fields
      if (!request.user_id) {
        throw new Error('user_id is required for notification');
      }
      if (!request.title || !request.body) {
        throw new Error('title and body are required for notification');
      }

      console.log('📧 NotificationService: Creating notification:', {
        user_id: request.user_id,
        title: request.title,
        type: request.type,
        organization_id: request.organization_id,
        lead_id: request.lead_id
      });

      const { data, error } = await supabase
        .from('notification')
        .insert({
          user_id: request.user_id,
          title: request.title,
          body: request.body,
          type: request.type,
          priority: request.priority || 'normal',
          channels: request.channels || ['in_app', 'push', 'email'],
          send_at: request.send_at || null,
          lead_id: request.lead_id || null,
          organization_id: request.organization_id || null,
          action_type: request.action_type || null,
          metadata: request.metadata || {}
        })
        .select()
        .single();

      if (error) {
        console.error('❌ NotificationService: Database error:', {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code
        });
        throw new Error(`Failed to create notification: ${error.message}`);
      }

      if (!data) {
        throw new Error('Notification was not created - no data returned');
      }

      console.log('✅ NotificationService: Notification created in database:', data.id);

      // Automatically trigger push notification
      try {
        await this.triggerPushNotification(data as Notification);
      } catch (pushError) {
        console.error('⚠️ NotificationService: Push notification failed (but notification was saved):', pushError);
        // Don't throw - notification is saved even if push fails
      }

      return data as Notification;
    } catch (error) {
      console.error('❌ NotificationService: Error in createNotification:', error);
      throw error;
    }
  }

  /**
   * Trigger push notification via webhook
   */
  private static async triggerPushNotification(notification: Notification): Promise<void> {
    try {
      // Call both webhook endpoints to ensure email notifications work
      const backendUrl = API_BASE_URL;
      const webhookUrls = [
        `${backendUrl}/webhook/notification/process`,
      ];

      const promises = webhookUrls.map(async (url) => {
        try {
          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notification })
          });

          if (!response.ok) {
            console.warn(`Failed to trigger webhook ${url}:`, await response.text());
          } else {
            console.log(`✅ Webhook ${url} triggered successfully`);
          }
        } catch (error) {
          console.error(`Error triggering webhook ${url}:`, error);
        }
      });

      await Promise.allSettled(promises);
    } catch (error) {
      console.error('Error triggering push notification:', error);
    }
  }

  /**
   * Get notifications for the current user
   */
  static async getNotifications(userId: string, limit = 50): Promise<Notification[]> {
    const { data, error } = await supabase
      .from('notification')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Failed to fetch notifications: ${error.message}`);
    }

    // Debug: Log the raw timestamps from database
    if (data && data.length > 0) {
      console.log('🔍 DEBUG Raw notification timestamps from DB:', data.map(n => ({
        id: n.id,
        title: n.title,
        created_at: n.created_at,
        created_at_type: typeof n.created_at
      })));
    }

    return data as Notification[];
  }

  /**
   * Mark notification as read
   */
  static async markAsRead(notificationId: number): Promise<void> {
    const { error } = await supabase
      .from('notification')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);

    if (error) {
      throw new Error(`Failed to mark notification as read: ${error.message}`);
    }
  }

  /**
   * Mark all notifications as read for a user
   */
  static async markAllAsRead(userId: string): Promise<void> {
    const { error } = await supabase
      .from('notification')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('read', false);

    if (error) {
      throw new Error(`Failed to mark all notifications as read: ${error.message}`);
    }
  }

  /**
   * Mark notification as sent
   */
  static async markAsSent(notificationId: number): Promise<void> {
    const { error } = await supabase
      .from('notification')
      .update({
        delivery_status: 'sent',
        sent_at: new Date().toISOString()
      })
      .eq('id', notificationId);

    if (error) {
      throw new Error(`Failed to mark notification as sent: ${error.message}`);
    }
  }

  /**
   * Create a test notification
   */
  static async createTestNotification(userId: string): Promise<Notification> {
    return this.createNotification({
      user_id: userId,
      title: 'Test Notification',
      body: 'This is a test push notification from RushClick CRM',
      type: 'message',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      metadata: {
        source: 'test_button',
        timestamp: Date.now()
      }
    });
  }
}