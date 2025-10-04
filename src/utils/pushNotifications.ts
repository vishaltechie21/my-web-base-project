/**
 * Push notification utilities for browser notifications
 */

import type { NotificationPermissionState } from '../types/notification';
import { onForegroundMessage, isFCMSupported } from '../lib/firebase';
import { FCMTokenService } from '../services/fcmTokenService';

export interface NotificationPermission {
  granted: boolean;
  permission: NotificationPermissionState;
}

export class PushNotificationManager {
  /**
   * Check if browser supports notifications
   */
  static isSupported(): boolean {
    return 'Notification' in window && 'serviceWorker' in navigator;
  }

  /**
   * Request notification permission
   */
  static async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported()) {
      return { granted: false, permission: 'denied' };
    }

    try {
      const permission = await Notification.requestPermission();
      return {
        granted: permission === 'granted',
        permission
      };
    } catch (error) {
      console.error('Error requesting notification permission:', error);
      return { granted: false, permission: 'denied' };
    }
  }

  /**
   * Check current permission status
   */
  static getPermissionStatus(): NotificationPermission {
    if (!this.isSupported()) {
      return { granted: false, permission: 'denied' };
    }

    return {
      granted: Notification.permission === 'granted',
      permission: Notification.permission
    };
  }

  /**
   * Show a push notification
   */
  static async showNotification(
    title: string,
    options: NotificationOptions = {}
  ): Promise<Notification | null> {
    if (!this.isSupported() || Notification.permission !== 'granted') {
      console.warn('Notifications not supported or permission not granted');
      return null;
    }

    const defaultOptions: NotificationOptions = {
      body: '',
      icon: '/logo.png',
      badge: '/logo.png',
      tag: 'rushclick-crm',
      requireInteraction: false,
      silent: false,
      ...options
    };

    try {
      const notification = new Notification(title, defaultOptions);
      
      // Auto-close notification after 5 seconds (unless requireInteraction is true)
      if (!defaultOptions.requireInteraction) {
        setTimeout(() => {
          notification.close();
        }, 5000);
      }

      return notification;
    } catch (error) {
      console.error('Error showing notification:', error);
      return null;
    }
  }

  /**
   * Register service worker for push notifications
   */
  static async registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (!('serviceWorker' in navigator)) {
      console.warn('Service Worker not supported');
      return null;
    }

    try {
      const registration = await navigator.serviceWorker.register('/sw.js');
      console.log('Service Worker registered:', registration);
      return registration;
    } catch (error) {
      console.error('Service Worker registration failed:', error);
      return null;
    }
  }

  /**
   * Initialize push notifications with FCM
   */
  static async initialize(userId?: string): Promise<boolean> {
    // Register service worker first
    await this.registerServiceWorker();
    
    // Request permission
    const permission = await this.requestPermission();
    
    if (permission.granted) {
      console.log('Push notifications initialized successfully');
      
      // Register FCM token if user is provided
      if (userId && isFCMSupported()) {
        const success = await FCMTokenService.initializeForUser(userId);
        if (success) {
          console.log('FCM token registered successfully');
          
          // Listen for foreground messages
          onForegroundMessage((payload) => {
            console.log('Foreground FCM message:', payload);
            // Handle foreground message if needed
          });
        } else {
          console.warn('Failed to register FCM token');
        }
      }
      
      return true;
    } else {
      console.warn('Push notifications permission denied:', permission.permission);
      return false;
    }
  }
}

/**
 * Hook to request notification permission
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  return PushNotificationManager.requestPermission();
}

/**
 * Hook to show a notification
 */
export async function showPushNotification(
  title: string,
  body?: string,
  options?: NotificationOptions
): Promise<Notification | null> {
  return PushNotificationManager.showNotification(title, { body, ...options });
}

/**
 * Initialize the push notification system
 */
export async function initializePushNotifications(userId?: string): Promise<boolean> {
  return PushNotificationManager.initialize(userId);
}
