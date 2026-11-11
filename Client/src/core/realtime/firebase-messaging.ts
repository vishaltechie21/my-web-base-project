import { initializeApp, type FirebaseOptions } from "firebase/app";
import {
  getMessaging,
  getToken,
  onMessage,
  isSupported,
} from "firebase/messaging";
import { supabase } from "@core/supabase/client";
import { getRuntimePublicConfig } from "@shared/config/runtimeConfig";

const runtimeConfig = getRuntimePublicConfig()?.firebase;

const firebaseConfig: FirebaseOptions = {
  apiKey: runtimeConfig?.apiKey || import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: runtimeConfig?.authDomain || import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: runtimeConfig?.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: runtimeConfig?.storageBucket || import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${runtimeConfig?.projectId || import.meta.env.VITE_FIREBASE_PROJECT_ID}.appspot.com`,
  messagingSenderId: runtimeConfig?.messagingSenderId || import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: runtimeConfig?.appId || import.meta.env.VITE_FIREBASE_APP_ID,
};

const app = initializeApp(firebaseConfig);

let messaging: ReturnType<typeof getMessaging> | null = null;
let messagingInitialized = false;

async function ensureMessagingInitialized(): Promise<void> {
  if (messagingInitialized) {
    return;
  }

  if (typeof window === "undefined") {
    return;
  }

  // Firebase web messaging only works on secure origins (https or localhost).
  // When accessed via plain IP (http://10.x.x.x) many browsers treat it as
  // insecure and the SDK can throw. We guard against that here so the app
  // still loads normally, just without web push.
  const supported = await isSupported().catch(() => false);
  if (!supported) {
    messagingInitialized = true;
    return;
  }

  try {
    messaging = getMessaging(app);

    onMessage(messaging!, (_payload: unknown) => {
      // You can show in-app notifications here
    });
  } catch (error) {
    console.error("❌ Failed to initialize Firebase messaging:", error);
  } finally {
    messagingInitialized = true;
  }
}

export async function requestNotificationPermission(userId: string) {
  try {

    await ensureMessagingInitialized();

    if (!messaging) {
      console.error("❌ Firebase messaging not available (unsupported or insecure origin)");
      return null;
    }

    const supported = await isSupported();
    if (!supported) {
      console.error("❌ Firebase messaging not supported in this browser");
      return null;
    }

    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration(
        "/firebase-messaging-sw.js",
      );
      if (!registration) {
        console.error("❌ Service worker not registered");
        return null;
      }
    }

    const permission = await Notification.requestPermission();

    if (permission === "granted") {

      const token = await getToken(messaging, {
        vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY || import.meta.env.VITE_VAPID_KEY,
      });

      if (token) {
        const result = await saveTokenToDatabase(userId, token);
        if (result.success) {
          return token;
        }
        console.error("❌ Failed to save FCM token:", result.error);
      } else {
        console.error("❌ No FCM token received");
      }
    }
  } catch (error) {
    console.error("❌ Error in notification permission:", error);
    console.error(
      "❌ Error details:",
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function saveTokenToDatabase(userId: string, token: string) {
  try {

    // Store FCM token directly in users table (using existing fcm_token column)
    const { data, error } = await supabase
      .from("users")
      .update({
        fcm_token: token,
        device_type: "web",
        user_agent: navigator.userAgent,
        token_active: true,
        last_token_refresh: new Date().toISOString(),
      })
      .eq("id", userId)
      .select();

    if (error) {
      console.error("❌ Supabase error saving token:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (err) {
    console.error("❌ Exception saving token:", err);
    return { success: false, error: err };
  }
}

/**
 * Remove FCM token and mark it as inactive on user logout
 */
export async function removeFcmToken(userId: string): Promise<void> {
  try {
    const { error } = await supabase
      .from("users")
      .update({
        fcm_token: null,
        token_active: false,
      })
      .eq("id", userId);

    if (error) {
      console.error("❌ Supabase error removing FCM token on logout:", error);
    } else {
      console.log("✅ FCM token removed and marked inactive in DB");
    }
  } catch (err) {
    console.error("❌ Exception removing FCM token on logout:", err);
  }
}

