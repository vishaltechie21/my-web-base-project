/**
 * Service Worker for Push Notifications with FCM support
 * This handles push events when the app is not in focus
 */

importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.0.0/firebase-messaging-compat.js');

// Firebase configuration for service worker
// Note: Service workers don't have access to environment variables,
// so we use the Firebase config directly
const firebaseConfig = {
  apiKey: "AIzaSyBTWyQvUi2c8eeKDQR9JUez3Sd6UnWihos",
  authDomain: "rushclick-f5035.firebaseapp.com",
  projectId: "rushclick-f5035",
  storageBucket: "rushclick-f5035.firebasestorage.app",
  messagingSenderId: "749183492921",
  appId: "1:749183492921:web:b7b042eb1b8db32ee17ee8",
  measurementId: "G-RED0FD4VTX"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Initialize Firebase Messaging
const messaging = firebase.messaging();

const CACHE_NAME = 'rushclick-crm-v1';
const STATIC_URLS_TO_CACHE = [
  '/logo.png',
  '/favicon.ico'
];

// Install event - cache static resources
self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Caching static resources...');
        return cache.addAll(STATIC_URLS_TO_CACHE);
      })
      .catch((error) => {
        console.error('Cache installation failed:', error);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((cacheName) => cacheName !== CACHE_NAME)
            .map((cacheName) => caches.delete(cacheName))
        );
      })
  );
});

// Handle FCM background messages
messaging.onBackgroundMessage((payload) => {
  console.log('FCM background message received:', payload);

  const notificationTitle = payload.notification?.title || 'RushClick CRM';
  const notificationOptions = {
    body: payload.notification?.body || 'New notification from RushClick CRM',
    icon: '/logo.png',
    badge: '/logo.png',
    tag: 'rushclick-crm',
    requireInteraction: false,
    silent: false,
    vibrate: [200, 100, 200],
    timestamp: Date.now(),
    data: payload.data || {}
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

// Fallback for non-FCM push events
self.addEventListener('push', (event) => {
  console.log('Push event received:', event);
  
  if (!event.data) {
    console.warn('Push event with no data');
    return;
  }

  const data = event.data.json();
  console.log('Push data:', data);

  const title = data.title || 'RushClick CRM';
  const options = {
    body: data.body || 'New notification from RushClick CRM',
    icon: data.icon || '/logo.png',
    badge: data.badge || '/logo.png',
    tag: data.tag || 'rushclick-crm',
    requireInteraction: data.requireInteraction || false,
    silent: data.silent || false,
    vibrate: data.vibrate || [200, 100, 200],
    timestamp: data.timestamp || Date.now(),
    data: data.data || {}
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Notification click event
self.addEventListener('notificationclick', (event) => {
  console.log('Notification clicked:', event);
  
  // Close the notification
  event.notification.close();

  // Focus or open the app
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((clientList) => {
      if (clientList.length > 0) {
        // Focus existing window
        const client = clientList[0];
        client.focus();
        
        // Send message to focus window
        client.postMessage({
          type: 'NOTIFICATION_CLICKED',
          notificationData: event.notification.data || {}
        });
      } else {
        // Open new window
        clients.openWindow('/');
      }
    })
  );
});

// Background sync event (for future offline support)
self.addEventListener('sync', (event) => {
  console.log('Background sync event:', event.tag);
  
  if (event.tag === 'notification-sync') {
    event.waitUntil(
      // Handle background sync here if needed
      console.log('Syncing notification data...')
    );
  }
});

// Handle messages from main thread
self.addEventListener('message', (event) => {
  console.log('Service Worker message received:', event.data);
  
  switch (event.data.type) {
    case 'SKIP_WAITING':
      self.skipWaiting();
      break;
    
    case 'GET_VERSION':
      event.ports[0].postMessage({ version: CACHE_NAME });
      break;
      
    default:
      console.warn('Unknown message type:', event.data.type);
  }
});

console.log('Service Worker script loaded');
