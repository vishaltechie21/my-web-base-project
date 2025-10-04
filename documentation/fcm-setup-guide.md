# FCM Push Notifications Setup Guide

This guide will help you complete the FCM (Firebase Cloud Messaging) setup for closed-browser push notifications.

## 🎯 What's Been Implemented

### ✅ **Frontend FCM Integration:**
- Firebase SDK installed and configured
- FCM token management system
- Automatic token registration on login
- Service worker with FCM support

### ✅ **Backend FCM Integration:**
- Firebase Admin SDK installed
- Real FCM notification sending
- Token management and cleanup
- Error handling and retry logic

### ✅ **Database Schema:**
- `user_device_tokens` table for FCM tokens
- Automatic token cleanup for failed tokens
- RLS policies for security

## 🔧 **What You Need to Do:**

### **Step 1: Firebase Project Setup**

1. **Go to Firebase Console**: https://console.firebase.google.com/
2. **Create New Project**:
   - Project name: `RushClick-CRM`
   - Enable Google Analytics (optional)
3. **Add Web App**:
   - Click "Add app" → Web (</>) icon
   - App nickname: `RushClick CRM Web`
   - Register app
4. **Get Configuration**:
   - Copy the `firebaseConfig` object
   - Note down the `messagingSenderId`

### **Step 2: Get VAPID Key**

1. **Go to Project Settings** → **Cloud Messaging**
2. **Generate VAPID Key**:
   - Click "Generate new key pair"
   - Copy the key (starts with `B...`)

### **Step 3: Get Service Account Key**

1. **Go to Project Settings** → **Service Accounts**
2. **Generate New Private Key**:
   - Click "Generate new private key"
   - Download the JSON file
   - Keep it secure

### **Step 4: Update Configuration Files**

#### **Frontend Configuration** (`src/lib/firebase.ts`):
```typescript
const firebaseConfig = {
  apiKey: "your-actual-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-actual-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "your-actual-sender-id",
  appId: "your-actual-app-id"
};

const VAPID_KEY = "your-actual-vapid-key";
```

#### **Service Worker** (`public/sw.js`):
```javascript
const firebaseConfig = {
  apiKey: "your-actual-api-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-actual-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "your-actual-sender-id",
  appId: "your-actual-app-id"
};
```

#### **Backend Configuration** (`costume-backend/src/config/firebase.ts`):
```typescript
const serviceAccount = {
  type: "service_account",
  project_id: "your-actual-project-id",
  private_key_id: "your-private-key-id",
  private_key: "-----BEGIN PRIVATE KEY-----\nyour-actual-private-key\n-----END PRIVATE KEY-----\n",
  client_email: "firebase-adminsdk-xxxxx@your-project-id.iam.gserviceaccount.com",
  client_id: "your-client-id",
  auth_uri: "https://accounts.google.com/o/oauth2/auth",
  token_uri: "https://oauth2.googleapis.com/token",
  auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs",
  client_x509_cert_url: "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-xxxxx%40your-project-id.iam.gserviceaccount.com"
};
```

### **Step 5: Apply Database Migrations**

```bash
cd supabase
npx supabase db push
```

### **Step 6: Update Webhook URL**

Update the webhook URL in the database trigger:

```sql
-- Run this in Supabase SQL Editor
UPDATE pg_proc 
SET prosrc = replace(prosrc, 'http://localhost:3001', 'https://your-actual-domain.com')
WHERE proname = 'notify_webhook';
```

### **Step 7: Test the System**

1. **Start Backend**:
   ```bash
   cd costume-backend
   npm start
   ```

2. **Start Frontend**:
   ```bash
   npm run dev
   ```

3. **Test Notifications**:
   - Login to your CRM
   - Click "Test Notification" button
   - Allow notifications when prompted
   - Close browser and test again

## 🔍 **Testing Scenarios**

### **Scenario 1: Browser Open**
- ✅ Should show in-app notification
- ✅ Should show browser notification
- ✅ Should register FCM token

### **Scenario 2: Browser Closed**
- ✅ Should show system notification
- ✅ Should work even when browser is closed
- ✅ Should handle notification clicks

### **Scenario 3: Multiple Devices**
- ✅ Each device gets its own FCM token
- ✅ Notifications sent to all active tokens
- ✅ Failed tokens are automatically cleaned up

## 📊 **Monitoring & Debugging**

### **Check FCM Token Registration**:
```sql
-- View registered FCM tokens
SELECT user_id, fcm_token, device_type, is_active, created_at 
FROM user_device_tokens 
ORDER BY created_at DESC;
```

### **Check Notification Status**:
```sql
-- View notification delivery status
SELECT id, title, delivery_status, sent_at, created_at 
FROM notification 
ORDER BY created_at DESC 
LIMIT 10;
```

### **Backend Logs**:
```bash
# Check webhook processing
tail -f costume-backend/logs/webhook.log
```

### **Browser Console**:
- Check for FCM token registration
- Monitor service worker messages
- Verify notification permissions

## 🚨 **Troubleshooting**

### **Common Issues:**

1. **FCM Token Not Generated**:
   - Check Firebase config
   - Verify VAPID key
   - Check browser console for errors

2. **Notifications Not Received**:
   - Verify service worker registration
   - Check FCM token in database
   - Verify backend Firebase Admin config

3. **Service Worker Errors**:
   - Check Firebase config in sw.js
   - Verify importScripts URLs
   - Check browser console

4. **Database Trigger Not Firing**:
   - Verify webhook URL accessibility
   - Check pg_net extension
   - Verify trigger exists

### **Debug Commands**:

```sql
-- Test webhook function
SELECT notify_webhook();

-- Check trigger status
SELECT tgname, tgenabled FROM pg_trigger WHERE tgname = 'notify_webhook_trigger';

-- View recent notifications
SELECT * FROM notification ORDER BY created_at DESC LIMIT 5;
```

## 🎉 **Expected Results**

After completing the setup:

1. **Login** → FCM token automatically registered
2. **Test Button** → Notification sent via FCM
3. **Close Browser** → Notifications still work
4. **Multiple Devices** → All devices receive notifications
5. **Failed Tokens** → Automatically cleaned up

## 🔐 **Security Notes**

1. **Keep Service Account Key Secure**: Never commit to version control
2. **Use Environment Variables**: Store sensitive config in env vars
3. **HTTPS Required**: FCM only works over HTTPS in production
4. **Token Cleanup**: Failed tokens are automatically deactivated

## 📈 **Next Steps**

Once FCM is working:

1. **Add Email Notifications**: Integrate SendGrid/SES
2. **Add SMS Notifications**: Integrate Twilio
3. **User Preferences**: Let users configure notification types
4. **Analytics**: Track notification engagement
5. **Templates**: Create reusable notification templates

The system is now ready for production FCM push notifications! 🚀
