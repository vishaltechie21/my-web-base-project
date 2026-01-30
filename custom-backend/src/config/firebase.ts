import admin from 'firebase-admin';
import type { messaging } from 'firebase-admin';

// Firebase Admin configuration - using environment variables with VITE_ fallbacks
const serviceAccount = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "rushclick-f5035",
  private_key_id: "50889e3a24b7525a04617f1e5e5057c208f8d40d",
  private_key: process.env.FIREBASE_PRIVATE_KEY || process.env.VITE_FIREBASE_PRIVATE_KEY || "-----BEGIN PRIVATE KEY-----\nMIIEvwIBADANBgkqhkiG9w0BAQEFAASCBKkwggSlAgEAAoIBAQC/77nS/1WBCF2h\nYygRcuwXMMnBOW0om5MUZyi7pZSUBoeDnjPib58sajGRP8bHXxM0bn8d8/mpORJQ\nW0BsufPveyNqK0r4Qw5gx4c9Fmq0HJQWy68D8H26uygCsLbyH4IFWhJlPzM8sI97\nmmzluBdK9rAtGpjmDY3C6RP9j2vID6obm2W2oqqzZ0VQEF9uICcSw6ajpN2yFbOx\ncyj6omAExLeVpPORKT2XVMg8Xf6wNBNGxL7NA5CXFbxf3rjQYEO4C4C6n9K+qIFy\nK+V1a2WEOk85TydHlmGuwZHpEUZ5nvMEEaJKrdEp1udA15+fXBFYI5f+oPWSoS7M\nlfSJP2YlAgMBAAECggEALfh8LKf4wf6vtE2URXedyeEm1YeMWE9Izzh1Blqeh0S4\nFONhoHClMmVd6WDZ2pswNZzoh9NNXwVbGFF+0PvJy/hVj2J+oo8nBLGNd+lkVa7J\nnlsbGEmzx3N3ngtWyg+XW/JKmSLlwfm06AEg53Vr6MnEgQ0PhXxGEaKzJcZB5ajG\nnsJch/3ZrMzFa2yOgB/rkdQ6WY5gjMHvGJwys+BfXB1sGsFcIJlpliPd3+XV1LhS\n9vaFTD8UPGbivaz5XFeUrvk2z1itHegc4xUIC3/TqQQfx1tPcri/vykX8W+or7kh\nFzeTIS7VEqhAQHEKcVALDIUaD5eeqTZS1iiT3Pwf4QKBgQDg6vIy4TLPR5J0Sw27\nB9I4k4OhKFw1QpFgcgBe08Anlar13OOzoyzqC5GQafYj/SQu8Z7LpaBez6/9OtSV\nh9jxjT9gyQYZrvMM9siPsMJAxJY042IOW6mdzscY8mC7PivN4ss2otL+pY7oAATC\nx4Grx22ug4snZMXJwwUh1F1KoQKBgQDadfqhGRKflbCEWOaTUBjG7mI28UW+u2dH\n8vEP2P+QmN8t0dSp3sTDI+HpW8k+lng9GTEuuxKSFqyN7UeCJv5zT3t3sJnK9ZHY\n8WLBBT4oQv54jb4dLota/QouOgYxeAREOtlhXVCKl/5hFqKpuYOqytZ/Dn8GB0Ds\nErAfvNBRBQKBgQC6Zry3Ih/j3WMo8hK9EGxO6yJJ65MPqM2m6pQYAtHbfJSlEp27\ngN52UYQf9VFC3kagiSqbh/Zy3Rjze1A3ZNCM0AzYf4GIw483DUeGnm0/FC2QQ2o+\nkATwfjBPIoC8bXgMN4tHCoZm+HqJF4railGTNcJWwToQOdoZroCQWtm+QQKBgQCj\nYhT9ovjQrW0ErlBT4FWHggWmPbABw7qsjr9HMO2BwTM423OHT/osT4vHsUPDMVnf\nqBWmc3aiF58ZzlnqtysaJlma3FNI/XwEmhNXdIpWJjSXCLskrAjBFfolNHQpTy8x\nsCmfreBsptwy1HD3Kq2UcHsXL0pEwewGIrviIJ5T2QKBgQC2LOCOSsN3k4hRPXz9\nNzk2ixEKKelEqyAPszvs06V2eqdIaxHtadvz7tSakY8RKc54aJGwXftu2iIKiwOQ\ngaR2wiDTjWxlwN+QmsOSqc3su8469YuUT/F5n5F2C2Gq3ymmBmefDWD/6hEXaQ/W\nHjuG0cKemj+T0acQXKJxFIRZ/w==\n-----END PRIVATE KEY-----\n",
  client_email: process.env.FIREBASE_CLIENT_EMAIL || process.env.VITE_FIREBASE_CLIENT_EMAIL || "firebase-adminsdk-fbsvc@rushclick-f5035.iam.gserviceaccount.com",
  client_id: "103798127389889488919",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40rushclick-f5035.iam.gserviceaccount.com",
  universe_domain: "googleapis.com"
};

// Initialize Firebase Admin (only if credentials are provided)
if (!admin.apps.length) {
  // Only initialize if we have real credentials (not placeholders)
  if (serviceAccount.project_id && serviceAccount.private_key) {
    try {
      console.log('🔧 Initializing Firebase Admin with project:', serviceAccount.project_id);
      console.log('📧 Using client email:', serviceAccount.client_email);
      
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
        projectId: serviceAccount.project_id
      });
      console.log('✅ Firebase Admin initialized with real credentials');
    } catch (error) {
      console.error('❌ Firebase Admin initialization failed:', error);
      console.log('⚠️  Firebase Admin not initialized - using simulation mode');
    }
  } else {
    console.log('⚠️  Firebase Admin not initialized - using placeholder credentials');
  }
}

export const firebaseAdmin = admin;

/**
 * Send FCM notification to specific tokens
 */
export async function sendFCMNotification(
  tokens: string[],
  notification: {
    title: string;
    body: string;
    data?: Record<string, string>;
  }
): Promise<{ successCount: number; failureCount: number; failedTokens: string[] }> {
  try {
    if (tokens.length === 0) {
      return { successCount: 0, failureCount: 0, failedTokens: [] };
    }

    // Check if Firebase Admin is initialized
    if (!admin.apps.length) {
      console.log('⚠️  Firebase Admin not initialized - simulating FCM notification');
      console.log(`Would send FCM notification to ${tokens.length} tokens:`, {
        title: notification.title,
        body: notification.body,
        tokens: tokens
      });
      
      // Simulate success for testing
      return {
        successCount: tokens.length,
        failureCount: 0,
        failedTokens: []
      };
    }

    const message = {
      notification: {
        title: notification.title,
        body: notification.body,
      },
      data: notification.data ? Object.fromEntries(
        Object.entries(notification.data).map(([key, value]) => [key, String(value)])
      ) : {},
      tokens: tokens,
    };

    const response = await admin.messaging().sendEachForMulticast(message);
    
    const failedTokens: string[] = [];

    (response.responses as messaging.SendResponse[]).forEach((resp, idx: number) => {
      if (!resp.success && tokens[idx]) {
        const token = tokens[idx]!;
        failedTokens.push(token);
        console.error(`Failed to send to token ${token}:`, resp.error);
      }
    });

    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
      failedTokens
    };
  } catch (error) {
    console.error('Error sending FCM notification:', error);
    return {
      successCount: 0,
      failureCount: tokens.length,
      failedTokens: tokens
    };
  }
}

/**
 * Send FCM notification to a single token
 */
export async function sendFCMNotificationToToken(
  token: string,
  notification: {
    title: string;
    body: string;
    data?: Record<string, string>;
  }
): Promise<boolean> {
  try {
    const message = {
      notification: {
        title: notification.title,
        body: notification.body,
      },
      data: notification.data || {},
      token: token,
    };

    const response = await admin.messaging().send(message);
    console.log('FCM notification sent successfully:', response);
    return true;
  } catch (error) {
    console.error('Error sending FCM notification to token:', error);
    return false;
  }
}
