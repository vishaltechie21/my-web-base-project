import { Request, Response } from 'express';
import { supabase } from '../config/database';
import { sendFCMNotification } from '../config/firebase';

export interface NotificationWebhookPayload {
  id: number;
  user_id: string;
  title: string;
  body: string;
  type: string;
  priority: string;
  channels: string[];
  lead_id?: string;
  organization_id?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Webhook to handle notification triggers
 * This endpoint will be called when a notification entry is inserted/updated
 */
export const handleNotificationWebhook = async (req: Request, res: Response) => {
  try {
    console.log('Notification webhook triggered:', req.body);
    
    const payload = req.body as NotificationWebhookPayload;
    
    if (!payload || !payload.id) {
      console.error('Invalid notification payload:', payload);
      return res.status(400).json({ error: 'Invalid notification payload' });
    }

    // Check if notification should be sent via push
    if (payload.channels.includes('push')) {
      await processPushNotification(payload);
    }

    // Check if notification should be sent via email
    if (payload.channels.includes('email')) {
      await processEmailNotification(payload);
    }

    // Check if notification should be sent via SMS
    if (payload.channels.includes('sms')) {
      await processSMSNotification(payload);
    }

    console.log(`Notification ${payload.id} processed successfully`);
    return res.status(200).json({ 
      success: true, 
      message: 'Notification processed successfully',
      notificationId: payload.id 
    });

  } catch (error) {
    console.error('Error processing notification webhook:', error);
    return res.status(500).json({ 
      error: 'Internal server error',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

/**
 * Process push notification using FCM
 */
async function processPushNotification(payload: NotificationWebhookPayload) {
  try {
    console.log('Processing push notification:', payload.id);
    
    // Get user's FCM tokens from database
    const fcmTokens = await getUserFCMTokens(payload.user_id);
    
    if (fcmTokens.length === 0) {
      console.log(`No FCM tokens found for user ${payload.user_id}`);
      await markNotificationFailed(payload.id, 'No FCM tokens found for user');
      return;
    }
    
    console.log(`Sending FCM notification to ${fcmTokens.length} tokens for user ${payload.user_id}`);
    
    // Send FCM notification
    const result = await sendFCMNotification(fcmTokens, {
      title: payload.title,
      body: payload.body,
      data: {
        notificationId: payload.id.toString(),
        type: payload.type,
        priority: payload.priority,
        ...payload.metadata
      }
    });
    
    if (result.successCount > 0) {
      // Mark notification as sent
      await markNotificationSent(payload.id);
      console.log(`FCM notification sent successfully: ${result.successCount}/${fcmTokens.length} tokens`);
      
      // Deactivate failed tokens
      if (result.failedTokens.length > 0) {
        await deactivateFailedTokens(result.failedTokens);
        console.log(`Deactivated ${result.failedTokens.length} failed FCM tokens`);
      }
    } else {
      // All tokens failed
      await markNotificationFailed(payload.id, 'All FCM tokens failed');
      console.log(`FCM notification failed for all ${fcmTokens.length} tokens`);
    }
    
  } catch (error) {
    console.error('Error processing push notification:', error);
    await markNotificationFailed(payload.id, error instanceof Error ? error.message : 'Unknown error');
  }
}

/**
 * Process email notification
 */
async function processEmailNotification(payload: NotificationWebhookPayload) {
  try {
    console.log('Processing email notification:', payload.id);
    
    // Here you would integrate with email service:
    // - SendGrid
    // - Amazon SES
    // - Mailchimp
    // - Custom SMTP
    
    console.log(`Would send email notification to user ${payload.user_id}`);
    // Implementation would go here
    
  } catch (error) {
    console.error('Error processing email notification:', error);
    await markNotificationFailed(payload.id, error instanceof Error ? error.message : 'Unknown error');
  }
}

/**
 * Process SMS notification
 */
async function processSMSNotification(payload: NotificationWebhookPayload) {
  try {
    console.log('Processing SMS notification:', payload.id);
    
    // Here you would integrate with SMS service:
    // - Twilio
    // - Amazon SNS
    // - Nexmo
    
    console.log(`Would send SMS notification to user ${payload.user_id}`);
    // Implementation would go here
    
  } catch (error) {
    console.error('Error processing SMS notification:', error);
    await markNotificationFailed(payload.id, error instanceof Error ? error.message : 'Unknown error');
  }
}


/**
 * Mark notification as sent in database
 */
async function markNotificationSent(notificationId: number) {
  const { error } = await supabase
    .from('notification')
    .update({ 
      delivery_status: 'sent',
      sent_time: new Date().toISOString()
    })
    .eq('id', notificationId);

  if (error) {
    console.error('Failed to mark notification as sent:', error);
  }
}

/**
 * Mark notification as failed in database
 */
async function markNotificationFailed(notificationId: number, errorMessage: string) {
  const { error } = await supabase
    .from('notification')
    .update({ 
      delivery_status: 'failed',
      metadata: supabase.rpc('jsonb_set', {
        jsonb_column: 'metadata',
        path: ['error'],
        new_value: { message: errorMessage, timestamp: new Date().toISOString() }
      })
    })
    .eq('id', notificationId);

  if (error) {
    console.error('Failed to mark notification as failed:', error);
  }
}

/**
 * Get user's FCM tokens for push notifications from notification table
 */
async function getUserFCMTokens(userId: string): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('notification')
      .select('fcm_token')
      .eq('user_id', userId)
      .eq('token_active', true)
      .not('fcm_token', 'is', null);

    if (error) {
      console.error('Error getting user FCM tokens:', error);
      return [];
    }

    // Get unique tokens
    const uniqueTokens = [...new Set(data.map(n => n.fcm_token).filter(Boolean))];
    return uniqueTokens;
  } catch (error) {
    console.error('Error getting user FCM tokens:', error);
    return [];
  }
}

/**
 * Deactivate failed FCM tokens in notification table
 */
async function deactivateFailedTokens(failedTokens: string[]): Promise<void> {
  try {
    const { error } = await supabase
      .from('notification')
      .update({ token_active: false })
      .in('fcm_token', failedTokens);

    if (error) {
      console.error('Error deactivating failed FCM tokens:', error);
    }
  } catch (error) {
    console.error('Error deactivating failed FCM tokens:', error);
  }
}

/**
 * Health check for notification webhook
 */
export const notificationHealthCheck = async (req: Request, res: Response) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'notification-webhook'
  });
};
