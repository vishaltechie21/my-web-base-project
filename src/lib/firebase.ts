import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';

// Firebase configuration from environment variables
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBTWyQvUi2c8eeKDQR9JUez3Sd6UnWihos",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "rushclick-f5035.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "rushclick-f5035",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "rushclick-f5035.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "749183492921",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:749183492921:web:b7b042eb1b8db32ee17ee8",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-RED0FD4VTX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firebase Cloud Messaging
export const messaging = getMessaging(app);

// VAPID key for web push from environment variables
const VAPID_KEY = import.meta.env.VITE_VAPID_KEY || "BASEmZeqi9uSxpF6g_LXLOL5Bid_twgSlnUR0h7wZdLrqUMK-Rlv6zmxaClzmzn7KGl6Z1UkrvY493g7ULgg0PA";

/**
 * Get FCM token for the current user
 */
export async function getFCMToken(): Promise<string | null> {
  try {
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY
    });
    
    if (token) {
      console.log('FCM Token:', token);
      return token;
    } else {
      console.log('No registration token available.');
      return null;
    }
  } catch (error) {
    console.error('An error occurred while retrieving token:', error);
    return null;
  }
}

/**
 * Listen for foreground messages
 */
export function onForegroundMessage(callback: (payload: any) => void) {
  onMessage(messaging, (payload) => {
    console.log('Message received in foreground:', payload);
    callback(payload);
  });
}

/**
 * Check if FCM is supported
 */
export function isFCMSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window;
}

export default app;
