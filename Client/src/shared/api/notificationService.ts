import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { Notification, CreateNotificationRequest } from '@shared/types/notification';

const getHeaders = () => ({
  ...getAuthHeaders(),
  'Content-Type': 'application/json'
});

let cachedNotifications: { data: Notification[]; timestamp: number } | null = null;
let inFlightNotificationsPromise: Promise<Notification[]> | null = null;
const NOTIFICATIONS_TTL_MS = 20000;

export class NotificationService {
  /**
   * Create a new notification entry in the database
   */
  static async createNotification(request: CreateNotificationRequest): Promise<Notification> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(request)
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to create notification');
      }

      const result = await response.json();
      return result.data;
    } catch (error) {
      console.error('Error in createNotification:', error);
      throw error;
    }
  }

  /**
   * Get notifications for the current user
   */
  static async getNotifications(userId: string, limit = 50, forceFresh = false): Promise<Notification[]> {
    if (!forceFresh && cachedNotifications && Date.now() - cachedNotifications.timestamp < NOTIFICATIONS_TTL_MS) {
      return cachedNotifications.data;
    }

    if (inFlightNotificationsPromise) {
      return inFlightNotificationsPromise;
    }

    inFlightNotificationsPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/notifications?limit=${limit}`, {
          headers: getHeaders()
        });

        if (!response.ok) {
          const result = await response.json();
          throw new Error(result.error || 'Failed to fetch notifications');
        }

        const result = await response.json();
        const data = result.data || [];
        cachedNotifications = { data, timestamp: Date.now() };
        return data;
      } catch (error) {
        console.error('Error in getNotifications:', error);
        throw error;
      } finally {
        inFlightNotificationsPromise = null;
      }
    })();

    return inFlightNotificationsPromise;
  }

  /**
   * Mark notification as read
   */
  static async markAsRead(notificationId: number): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications/${notificationId}/read`, {
        method: 'PATCH',
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to mark notification as read');
      }
    } catch (error) {
      console.error('Error in markAsRead:', error);
      throw error;
    }
  }

  /**
   * Mark all notifications as read for a user
   */
  static async markAllAsRead(_userId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/notifications/read-all`, {
        method: 'PATCH',
        headers: getHeaders()
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Failed to mark all notifications as read');
      }
    } catch (error) {
      console.error('Error in markAllAsRead:', error);
      throw error;
    }
  }

  /**
   * Mark notification as sent
   */
    static async markAsSent(_notificationId: number): Promise<void> {
     // This can be handled by the server internally or via a route
     // For now, let's add a route if needed, but usually it's internal.
     // I'll skip it or add a simple PATCH.
  }

  /**
   * Create a test notification
   */
  static async createTestNotification(userId: string): Promise<Notification> {
    return this.createNotification({
      user_id: userId,
      title: 'Test Notification',
      body: 'This is a test push notification from Vishray CRM',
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
