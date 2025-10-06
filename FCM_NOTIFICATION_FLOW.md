# FCM Push Notification Flow - Complete Guide

## 🎯 How It Works

### Complete Flow Diagram
```
┌─────────────────┐
│  User clicks    │
│  "Test Button"  │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────┐
│  NotificationCentre.tsx         │
│  - testNotification() called    │
└────────┬────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  NotificationService.ts          │
│  - createNotification()          │
│  - INSERT into notification table│
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  NotificationService.ts          │
│  - triggerPushNotification()     │
│  - HTTP POST to webhook          │
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  Backend: notificationWebhook.ts │
│  POST /webhook/notification/process │
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  1. Get user's FCM token         │
│     from users table             │
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  2. Send FCM notification        │
│     via Firebase Admin SDK       │
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  3. Update notification status   │
│     in database (sent/failed)    │
└────────┬─────────────────────────┘
         │
         ▼
┌──────────────────────────────────┐
│  🎉 Push notification appears    │
│     on user's device!            │
└──────────────────────────────────┘
```

## 📋 Prerequisites

1. **FCM Token Generated**: User must have logged in and FCM token saved in `users.fcm_token`
2. **Backend Running**: `costume-backend` must be running on port 3002
3. **Notification Permission**: Browser must have granted notification permission

## 🚀 How to Test

### Method 1: Using the Test Script (Recommended)

```bash
# Make sure backend is running
cd costume-backend
npm start

# In another terminal, run the test script
cd RushClick_CRM
node scripts/test-fcm-notification.mjs
```

**Expected Output:**
```
🚀 FCM NOTIFICATION TEST SCRIPT
✅ Backend is healthy
✅ Found user: John Doe (john@example.com)
✅ Notification created with ID: 123
✅ Webhook processed successfully and push notification sent!
✅ Notification marked as SENT in database!
✅ TEST COMPLETED SUCCESSFULLY!
📱 Check your device for the push notification!
```

### Method 2: Using the UI

1. **Login to the app**
2. **Click the "Test Notification" button** in the header
3. **Check your device** for the push notification

## 🔍 Debugging

### Check if Backend is Running
```bash
curl http://localhost:3002/webhook/notification/health
```

Expected: `{ "status": "healthy", ... }`

### Check if User has FCM Token
```sql
SELECT id, email, name, fcm_token, token_active 
FROM users 
WHERE fcm_token IS NOT NULL AND token_active = true;
```

### Check Notification Table
```sql
SELECT id, user_id, title, delivery_status, sent_at, created_at 
FROM notification 
ORDER BY created_at DESC 
LIMIT 10;
```

### Backend Logs
The backend logs show detailed information:
```
🚀 WEBHOOK CALLED - Raw payload: {...}
Processing notification: {...}
Sending FCM notification to token: ...
✅ FCM result: { successCount: 1, failureCount: 0 }
```

## 🛠️ Configuration

### Frontend (src/services/notificationService.ts)
```typescript
// Webhook URL - Update if backend runs on different port
const webhookUrl = 'http://localhost:3002/webhook/notification/process';
```

### Backend (costume-backend/.env)
```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

## 📊 Database Schema

### notification table
```sql
- id: serial primary key
- user_id: uuid (references users.id)
- title: text
- body: text
- type: enum (message, lead_assigned, etc.)
- priority: enum (low, normal, high, urgent)
- channels: text[] (in_app, push, email, sms)
- delivery_status: enum (pending, sent, failed, delivered)
- sent_at: timestamptz
- created_at: timestamptz
- metadata: jsonb
```

### users table (FCM fields)
```sql
- fcm_token: text
- device_type: text (web, android, ios)
- user_agent: text
- token_active: boolean
- last_token_refresh: timestamptz
```

## 🔐 Security Notes

1. **Service Role Key**: Never expose `SUPABASE_SERVICE_ROLE_KEY` to frontend
2. **Firebase Credentials**: Backend uses service account credentials
3. **Token Validation**: Webhook validates user has active FCM token

## ❌ Common Issues

### Issue: "No FCM token found for user"
**Solution**: Login to the app to generate FCM token

### Issue: "Backend is not reachable"
**Solution**: Start backend: `cd costume-backend && npm start`

### Issue: "Notification created but not received"
**Solutions**:
1. Check backend logs for errors
2. Verify Firebase credentials are correct
3. Check browser notification permission
4. Verify FCM token is still valid

### Issue: "delivery_status stays 'pending'"
**Solution**: Webhook is not being triggered. Check:
1. Backend is running
2. Webhook URL is correct
3. Check backend logs for errors

## 📝 Code Files

### Frontend
- `src/components/NotificationCentre.tsx` - UI component with test button
- `src/services/notificationService.ts` - Creates notifications and triggers webhook
- `src/notifications/firebase.ts` - FCM token generation
- `src/types/notification.ts` - TypeScript types

### Backend
- `costume-backend/src/routes/notificationWebhook.ts` - Webhook endpoint
- `costume-backend/src/config/firebase.ts` - Firebase Admin SDK
- `costume-backend/server.ts` - Express server

### Database
- `supabase/migrations/20250927074555_add_notification_table.sql` - Notification table
- `supabase/migrations/20250103_240000_add_fcm_tokens_to_users_table.sql` - FCM fields

### Testing
- `scripts/test-fcm-notification.mjs` - Automated test script

## 🎉 Success Indicators

✅ Test script completes successfully
✅ Notification appears in database with status 'sent'
✅ Push notification appears on your device
✅ Backend logs show successful FCM send
✅ In-app notification appears in notification center

## 📞 Support

If issues persist:
1. Run the test script and share output
2. Check backend logs
3. Verify database entries
4. Check browser console for errors
