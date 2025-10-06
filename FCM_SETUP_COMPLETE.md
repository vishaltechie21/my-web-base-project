# FCM Push Notifications - Complete Setup & Test Guide

## ✅ Current Status

Your FCM notification system is **FULLY CONFIGURED** and ready to use!

## 🎯 How It Works (Summary)

1. **Click "Test Notification" button** → Creates entry in `notification` table
2. **NotificationService** → Calls webhook at `http://localhost:3002/webhook/notification/process`
3. **Backend webhook** → Gets user's FCM token from database
4. **Backend** → Sends push notification via Firebase Admin SDK
5. **User's device** → Receives push notification! 🎉

## 🚀 Quick Start

### 1. Start Backend Server
```bash
cd costume-backend
npm install  # First time only
npm start
```

You should see:
```
🚀 Google Ads Webhook Server Started
Port: 3002
Notification Webhook URL: http://localhost:3002/webhooks/notifications
✅ Server is ready to receive webhooks!
```

### 2. Start Frontend
```bash
# In another terminal
cd RushClick_CRM
npm run dev
```

### 3. Login to App
- Go to `http://localhost:5173` (or your Vite port)
- Login with your credentials
- **FCM token will be automatically generated** and saved to database

### 4. Test Push Notification

**Option A: Using UI**
1. Click the "Test Notification" button in the header
2. Check your device for push notification!

**Option B: Using Test Script**
```bash
cd RushClick_CRM
node scripts/simple-fcm-test.mjs
```

## 🧪 Test Scripts

### Simple Test (Recommended for Quick Testing)
```bash
node scripts/simple-fcm-test.mjs
```
- Finds user with FCM token
- Creates notification
- Triggers webhook
- Verifies status

### Comprehensive Test (Full Analysis)
```bash
node scripts/test-fcm-notification.mjs
```
- Tests backend health
- Detailed logging
- Step-by-step verification
- Full error reporting

## 🔍 Verification Checklist

### ✅ Backend is Running
```bash
curl http://localhost:3002/webhook/notification/health
```
Expected: `{"status":"healthy","service":"Notification Webhook"}`

### ✅ User has FCM Token
Check in Supabase:
```sql
SELECT id, email, fcm_token, token_active 
FROM users 
WHERE fcm_token IS NOT NULL 
AND token_active = true;
```

### ✅ Notification Permission Granted
Check in browser console:
```javascript
console.log(Notification.permission); // Should be "granted"
```

### ✅ Service Worker Registered
Check in browser console:
```javascript
navigator.serviceWorker.getRegistrations().then(regs => {
  console.log('Service Workers:', regs);
});
```

## 📊 Database Tables

### `notification` table
Stores all notifications:
```sql
CREATE TABLE notification (
  id SERIAL PRIMARY KEY,
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type crm_notification_type NOT NULL,
  priority crm_notification_priority DEFAULT 'normal',
  channels TEXT[] DEFAULT ARRAY['in_app'],
  delivery_status crm_notification_delivery_status DEFAULT 'pending',
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);
```

### `users` table (FCM fields)
Stores FCM tokens:
```sql
ALTER TABLE users ADD COLUMN fcm_token TEXT;
ALTER TABLE users ADD COLUMN device_type TEXT DEFAULT 'web';
ALTER TABLE users ADD COLUMN token_active BOOLEAN DEFAULT TRUE;
ALTER TABLE users ADD COLUMN last_token_refresh TIMESTAMPTZ;
```

## 🔧 Configuration Files

### Frontend `.env` (if needed)
```env
VITE_BACKEND_URL=http://localhost:3002
```

### Backend `.env` (Required)
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

## 🎯 Complete Flow Visualization

```
USER ACTION
    │
    ▼
[Test Button Click]
    │
    ▼
NotificationCentre.tsx
  └─> testNotification()
    │
    ▼
NotificationService.ts
  └─> createNotification()
    │
    ├─> INSERT INTO notification (✅ Saved to DB)
    │
    └─> triggerPushNotification()
          │
          ▼
    HTTP POST to Backend
      localhost:3002/webhook/notification/process
          │
          ▼
Backend: notificationWebhook.ts
  ├─> Get notification data
  ├─> Check channels includes 'push'
  ├─> Query users table for FCM token
  │
  ├─> IF token found:
  │   ├─> Send FCM via Firebase Admin SDK
  │   ├─> Update notification.delivery_status = 'sent'
  │   └─> ✅ SUCCESS
  │
  └─> IF no token:
      └─> ⚠️  Log "No FCM token found"
          │
          ▼
    🔔 PUSH NOTIFICATION SENT!
```

## 📱 What Users See

### In-App Notification
- Appears in notification center (bell icon)
- Shows title, body, timestamp
- Unread indicator

### Push Notification
- Appears on device even if browser is closed
- System notification (like Slack, Gmail)
- Title: "Test Push Notification"
- Body: "This is a test push notification from RushClick CRM"
- Icon: Your app logo

## 🐛 Troubleshooting

### Problem: "No FCM token found"
**Solution:** Login to the app to generate FCM token

**Verify:**
```sql
SELECT fcm_token FROM users WHERE id = 'your_user_id';
```

### Problem: "Backend not reachable"
**Solution:** Start backend server

**Verify:**
```bash
curl http://localhost:3002/webhook/notification/health
```

### Problem: "Notification created but not received"
**Check:**
1. Backend logs: `cd costume-backend && npm start`
2. Browser console: Check for errors
3. Notification permission: Should be "granted"
4. Service worker: Should be registered

**Backend Logs Should Show:**
```
🚀 WEBHOOK CALLED - Raw payload: ...
Processing notification: { id: 123, ... }
Sending FCM notification to token: ...
FCM result: { successCount: 1, failureCount: 0 }
```

### Problem: "delivery_status stays 'pending'"
**Cause:** Webhook not triggered or failed

**Solutions:**
1. Check backend is running
2. Check webhook URL in notificationService.ts
3. Check backend logs for errors
4. Manually trigger: `node scripts/simple-fcm-test.mjs`

## 📝 Code Examples

### Create Custom Notification
```typescript
import { NotificationService } from './services/notificationService';

await NotificationService.createNotification({
  user_id: userId,
  title: 'New Lead Assigned',
  body: 'John Doe has been assigned to you',
  type: 'lead_assigned',
  priority: 'high',
  channels: ['in_app', 'push'],
  lead_id: 'lead_123',
  metadata: { source: 'auto_assignment' }
});
```

### Direct Database Insert (for testing)
```sql
INSERT INTO notification (
  user_id, 
  title, 
  body, 
  type, 
  priority, 
  channels,
  delivery_status
) VALUES (
  'your_user_uuid',
  'Test Title',
  'Test Body',
  'message',
  'normal',
  ARRAY['in_app', 'push']::text[],
  'pending'
);
```

## 🎉 Success Indicators

When everything works correctly:

✅ Backend starts without errors
✅ Frontend generates FCM token on login
✅ FCM token appears in `users.fcm_token` column
✅ Clicking "Test Notification" creates DB entry
✅ Webhook is called automatically
✅ Backend logs show successful FCM send
✅ Notification status changes to 'sent'
✅ **Push notification appears on your device!**

## 📞 Next Steps

1. **Test the setup:** Run `node scripts/simple-fcm-test.mjs`
2. **Click the UI button:** Test from the app interface
3. **Integrate real events:** Add notifications for lead assignments, status changes, etc.
4. **Monitor:** Watch backend logs to see notifications being sent

## 🔗 File Locations

### Frontend
- Button: `src/components/NotificationCentre.tsx`
- Service: `src/services/notificationService.ts`
- FCM Token: `src/notifications/firebase.ts`

### Backend
- Webhook: `costume-backend/src/routes/notificationWebhook.ts`
- Firebase: `costume-backend/src/config/firebase.ts`
- Server: `costume-backend/server.ts`

### Tests
- Simple: `scripts/simple-fcm-test.mjs`
- Comprehensive: `scripts/test-fcm-notification.mjs`

---

**🎯 YOU ARE READY TO TEST!**

Run: `node scripts/simple-fcm-test.mjs`
