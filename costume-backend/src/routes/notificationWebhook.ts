import express from 'express';
import { sendFCMNotification } from '../config/firebase.js';

const router = express.Router();

/**
 * Process notification and send push notification
 * This endpoint handles automatic push notifications when a notification is created
 */
router.post('/process', async (req, res) => {
  try {
    console.log('🚀 WEBHOOK CALLED - Raw payload:', JSON.stringify(req.body, null, 2));
    console.log('🚀 WEBHOOK CALLED - Headers:', JSON.stringify(req.headers, null, 2));
    console.log('🚀 WEBHOOK CALLED - Timestamp:', new Date().toISOString());
    
    // Supabase webhook sends: { type: "INSERT", table: "notification", new_record: {...} }
    // Our frontend sends: { notification: {...} }
    let notification;
    
    if (req.body.new_record) {
      // Supabase webhook format
      notification = req.body.new_record;
    } else if (req.body.notification) {
      // Our custom format
      notification = req.body.notification;
    } else {
      // Direct format (fallback)
      notification = req.body;
    }

    if (!notification || !notification.id) {
      res.status(400).json({ error: 'Notification data is required' });
      return;
    }

    console.log('Processing notification:', {
      id: notification.id,
      user_id: notification.user_id,
      title: notification.title,
      type: notification.type,
      channels: notification.channels
    });

    // Check if push notification should be sent
    const shouldSendPush = notification.channels && 
                          notification.channels.includes('push') && 
                          notification.type !== 'system_alert'; // Skip system alerts
    
    if (!shouldSendPush) {
      console.log('Skipping push notification - not required for this type/channel');
      res.json({ 
        success: true, 
        message: 'Notification processed (no push required)',
        pushSent: false
      });
      return;
    }

    // Get user's FCM token
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('fcm_token')
      .eq('id', notification.user_id)
      .eq('token_active', true)
      .not('fcm_token', 'is', null)
      .single();

    if (userError || !userData?.fcm_token) {
      console.log('No FCM token found for user:', notification.user_id);
      res.json({ 
        success: true, 
        message: 'No FCM token found',
        pushSent: false
      });
      return;
    }

    // Send FCM notification
    console.log('Sending FCM notification to token:', userData.fcm_token.substring(0, 20) + '...');
    
    const result = await sendFCMNotification([userData.fcm_token], {
      title: notification.title,
      body: notification.body,
      data: notification.metadata || {}
    });

    console.log('FCM result:', {
      successCount: result.successCount,
      failureCount: result.failureCount,
      failedTokens: result.failedTokens.length
    });

    // Update notification status in database
    await supabase
      .from('notification')
      .update({ 
        delivery_status: result.successCount > 0 ? 'sent' : 'failed',
        sent_at: new Date().toISOString()
      })
      .eq('id', notification.id);

    res.json({
      success: true,
      message: 'Push notification processed',
      pushSent: true,
      result: {
        successCount: result.successCount,
        failureCount: result.failureCount
      }
    });

  } catch (error) {
    console.error('Error processing notification:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to process notification',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

/**
 * Health check for notification webhook
 */
router.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    service: 'Notification Webhook',
    timestamp: new Date().toISOString()
  });
});

export default router;
