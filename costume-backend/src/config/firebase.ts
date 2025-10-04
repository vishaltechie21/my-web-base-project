import admin from 'firebase-admin';

// Firebase Admin configuration from environment variables
const serviceAccount = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID || "rushclick-f5035",
  private_key_id: "fbsvc-key-id",
  private_key: process.env.FIREBASE_PRIVATE_KEY ? 
    (process.env.FIREBASE_PRIVATE_KEY.includes('-----BEGIN PRIVATE KEY-----') ? 
      process.env.FIREBASE_PRIVATE_KEY : 
      `-----BEGIN PRIVATE KEY-----\n${process.env.FIREBASE_PRIVATE_KEY}\n-----END PRIVATE KEY-----`) :
    "-----BEGIN PRIVATE KEY-----\nPvV7CjJ9iavimCh4sCmWmjdfvdOh28a6JmmtKSj_nJU\n-----END PRIVATE KEY-----\n",
  client_email: process.env.FIREBASE_CLIENT_EMAIL || "firebase-adminsdk-fbsvc@rushclick-f5035.iam.gserviceaccount.com",
  client_id: "749183492921",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40rushclick-f5035.iam.gserviceaccount.com"
};

// Initialize Firebase Admin (only if credentials are provided)
if (!admin.apps.length) {
  // Only initialize if we have real credentials (not placeholders)
  if (serviceAccount.project_id !== 'your-project-id') {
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
    if (!admin.apps.length || serviceAccount.project_id === 'your-project-id') {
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
      data: notification.data || {},
      tokens: tokens,
    };

    const response = await admin.messaging().sendEachForMulticast(message);
    
    const failedTokens: string[] = [];

    response.responses.forEach((resp: any, idx: number) => {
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
