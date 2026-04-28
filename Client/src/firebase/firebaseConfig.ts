import { initializeApp, type FirebaseOptions } from "firebase/app";
import { getMessaging, type Messaging } from "firebase/messaging";
import { getRuntimePublicConfig } from '../config/runtimeConfig';

const config = getRuntimePublicConfig()?.firebase || {};

const firebaseConfig: FirebaseOptions = {
  apiKey: config.apiKey || import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: config.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: config.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: config.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${config.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID}.appspot.com`,
  messagingSenderId: config.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: config.appId || import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);
export const messaging: Messaging = getMessaging(app);

