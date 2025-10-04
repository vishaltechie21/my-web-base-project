# Push Notification System Setup Guide

This guide will help you set up the push notification system for RushClick CRM.

## System Overview

The push notification system works with the following flow:

1. **Notification Creation**: A notification entry is created in the `notification` table
2. **Database Trigger**: A PostgreSQL trigger automatically calls the webhook endpoint
3. **Webhook Processing**: The webhook receives the notification data and processes it
4. **Channel Delivery**: The notification is sent via configured channels (push, email, SMS)
5. **Status Tracking**: Delivery status is updated in the database

## Components Created

### Frontend (React App)

1. **Notification Types** (`src/types/notification.ts`)
   - TypeScript interfaces for notifications
   - Support for multiple notification types and channels

2. **Notification Service** (`src/services/notificationService.ts`)
   - CRUD operations for notifications
   - Test notification creation

3. **Push Notification Manager** (`src/utils/pushNotifications.ts`)
   - Browser notification permissions
   - Service worker management
   - Notification display

4. **Notification Centre Component** (`src/components/NotificationCentre.tsx`)
   - In-app notification display
   - Permission management
   - Test button functionality

5. **Service Worker** (`public/sw.js`)
   - Handles push events when app is closed
   - Manages notification clicks and actions

### Backend (Node.js API)

1. **Webhook Handler** (`costume-backend/src/webhook/notificationWebhook.ts`)
   - Processes incoming webhook calls
   - Handles multiple channels (push, email, SMS)
   - Status tracking and error handling

2. **Notification Routes** (`costume-backend/src/routes/notifications.ts`)
   - RESTful endpoints for notification webhooks
   - Health check endpoint

### Database (Supabase)

1. **Notification Table** (existing migration)
   - Stores notification data
   - Supports multiple channels and priorities

2. **Webhook Trigger** (`supabase/migrations/20250103_220000_setup_notification_webhook_trigger.sql`)
   - Automatic webhook firing on notification insert
   - Uses pg_net for HTTP requests

## Configuration Steps

### 1. Database Configuration

1. **Run the webhook trigger migration**:
   ```bash
   cd supabase
   npx supabase db push
   ```

2. **Verify the trigger is created**:
   ```sql
   SELECT * FROM pg_proc WHERE proname = 'notify_webhook';
   SELECT * FROM pg_trigger WHERE tgname = 'notify_webhook_trigger';
   ```

### 2. Frontend Configuration

1. **Ensure npm dependencies include notification APIs**:
   ```bash
   npm install
   npm run build
   ```

2. **Test browser permissions**:
   - Open your app in Chrome/Firefox
   - Check if browser notification permission is requested
   - Test with the "Test Notification" button

### 3. Backend Configuration

1. **Update webhook URL in the database trigger**:
   ```sql
   -- Update the webhook_url in the notify_webhook function
   UPDATE pg_proc SET prosrc = replace(prosrc, 'http://localhost:3001', 'https://your-domain.com')
   WHERE proname = 'notify_webhook';
   ```

2. **Start the backend server**:
   ```bash
   cd costume-backend
   npm start
   ```

3. **Test the webhook endpoint**:
   ```bash
   curl -X POST http://localhost:3001/webhooks/notifications/health
   ```

## Testing the System

### 1. Enable Browser Notifications

1. Open your CRM in a web browser
2. Look for the notification bell icon in the header
3. Click "Test Notification" button
4. Allow notifications when prompted

### 2. Create Test Notification

1. Click the "Test Notification" button in the header
2. This will:
   - Create a notification entry in the database
   - Trigger the webhook
   - Send a browser push notification
   - Update the in-app notification list

### 3. Verify Webhook Flow

1. Check browser network tab for webhook calls
2. Check backend logs for webhook processing
3. Check database for delivery status updates

## Production Considerations

### 1. Webhook URL Configuration

Update the webhook URL in the database trigger to point to your production backend:

```sql
-- Replace localhost URL with production URL
UPDATE pg_proc SET prosrc = replace(prosrc, 'http://localhost:3001', 'https://api.yourdomain.com')
WHERE proname = 'notify_webhook';
```

### 2. Push Service Integration

For production push notifications, integrate with a service like:
- **Firebase Cloud Messaging (FCM)**
- **OneSignal**
- **Pusher**
- **Apple Push Notification Service (APNs)**

### 3. Email Service Integration

For email notifications, integrate with:
- **SendGrid**
- **Amazon SES**
- **Mailchimp**
- **Custom SMTP**

### 4. SMS Service Integration

For SMS notifications, integrate with:
- **Twilio**
- **Amazon SNS**
- **Nexmo**

## Security Considerations

1. **Webhook Authentication**: Add API key validation to webhook endpoints
2. **HTTPS Only**: Use HTTPS for all webhook URLs in production
3. **Rate Limiting**: Implement rate limiting for webhook calls
4. **Input Validation**: Validate all webhook payloads

## Monitoring and Debugging

### 1. Webhook Logs

Monitor webhook processing in your backend logs:
```bash
# Check webhook logs
tail -f costume-backend/logs/webhook.log
```

### 2. Database Monitoring

```sql
-- Check notification delivery status
SELECT type, priority, delivery_status, COUNT(*) 
FROM notification 
GROUP BY type, priority, delivery_status;

-- Check recent failed notifications
SELECT * FROM notification 
WHERE delivery_status = 'failed' 
ORDER BY created_at DESC 
LIMIT 10;
```

### 3. Browser Console

Check browser console for notification-related errors:
- Service worker registration issues
- Permission denied errors
- Network errors

## Troubleshooting

### Common Issues

1. **Service Worker Not Registering**
   - Ensure `public/sw.js` exists
   - Check browser console for errors
   - Verify HTTPS in production

2. **Webhook Not Firing**
   - Check if trigger exists: `SELECT * FROM pg_trigger WHERE tgname = 'notify_webhook_trigger';`
   - Verify webhook URL is accessible
   - Check backend server is running

3. **Notifications Not Showing**
   - Check notification permissions: `Notification.permission`
   - Verify service worker is active
   - Check browser notification settings

4. **Database Trigger Failures**
   - Ensure pg_net extension is enabled
   - Check database logs for errors
   - Verify webhook URL reachability

### Debug Commands

```sql
-- Test webhook function directly
SELECT notify_webhook();

-- Check trigger status
SELECT tgname, tgenabled FROM pg_trigger WHERE tgname = 'notify_webhook_trigger';

-- View notification table
SELECT * FROM notification ORDER BY created_at DESC LIMIT 5;
```

## Next Steps

After the basic system is working:

1. **Implement Real Push Services**: Replace simulation with actual FCM/OneSignal
2. **Add Email Notifications**: Integrate with SendGrid/SES
3. **Implement SMS**: Add Twilio integration
4. **Add Notification Templates**: Create reusable notification templates
5. **Implement User Preferences**: Let users configure notification preferences
6. **Add Retry Logic**: Implement retry mechanisms for failed deliveries
7. **Add Analytics**: Track notification engagement metrics

This system provides a solid foundation for push notifications in your CRM. The webhook-based architecture ensures scalability and reliability.
