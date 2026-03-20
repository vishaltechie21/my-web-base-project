import { initializeApp, type FirebaseOptions } from "firebase/app";
import {
  getMessaging,
  getToken,
  onMessage,
  isSupported,
  type Messaging,
} from "firebase/messaging";
import { supabase } from "../../../supabase/lib/supabase";

const firebaseConfig: FirebaseOptions = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.appspot.com`,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

const app = initializeApp(firebaseConfig);

let messaging: Messaging | null = null;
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

    onMessage(messaging, (payload) => {
      console.log("📱 Foreground message received:", payload);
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
    console.log("🔧 Starting notification permission request for:", userId);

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

    console.log("🔧 Firebase messaging is supported");

    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration(
        "/firebase-messaging-sw.js",
      );
      if (!registration) {
        console.error("❌ Service worker not registered");
        return null;
      }
      console.log("🔧 Service worker registered:", registration.scope);
    }

    const permission = await Notification.requestPermission();
    console.log("🔧 Permission result:", permission);

    if (permission === "granted") {
      console.log("🔧 Requesting FCM token...");

      const token = await getToken(messaging, {
        vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY || import.meta.env.VITE_VAPID_KEY,
      });

      console.log(
        "🔧 FCM Token received:",
        token ? `${token.substring(0, 20)}...` : "null",
      );

      if (token) {
        console.log("🔧 Saving token to database...");
        const result = await saveTokenToDatabase(userId, token);
        if (result.success) {
          console.log("✅ FCM token saved successfully 👉 " + token);
          return token;
        }
        console.error("❌ Failed to save FCM token:", result.error);
      } else {
        console.error("❌ No FCM token received");
      }
    } else {
      console.warn("❌ Notification permission denied");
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
    console.log("🔧 Attempting to save token for user:", userId);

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

    console.log("✅ Token saved to users table successfully:", data);
    return { success: true, data };
  } catch (err) {
    console.error("❌ Exception saving token:", err);
    return { success: false, error: err };
  }
}
