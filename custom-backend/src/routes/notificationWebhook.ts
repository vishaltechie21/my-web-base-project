import express from 'express';
import { sendFCMNotification } from '../config/firebase.js';
import { emailService } from '../services/emailService.js';
import { supabase } from '../config/database.js';
import { NotificationSocketService } from '../services/notificationSocketService.js';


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
    
    // Check if email notification should be sent
    const shouldSendEmail = notification.channels && 
                           notification.channels.includes('email');
    
    console.log('Notification channels:', notification.channels);
    console.log('Should send push:', shouldSendPush);
    console.log('Should send email:', shouldSendEmail);
    
    let pushResult = { success: false, message: 'Not required' };
    let emailResult = { success: false, message: 'Not required' };

    // Process Push Notification
    if (shouldSendPush) {
      try {
        console.log('Processing push notification...');
        
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('fcm_token')
          .eq('id', notification.user_id)
          .eq('token_active', true)
          .not('fcm_token', 'is', null)
          .single();

        if (userError || !userData?.fcm_token) {
          console.log('No FCM token found for user:', notification.user_id);
          pushResult = { success: false, message: 'No FCM token found' };
        } else {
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

          pushResult = { 
            success: result.successCount > 0, 
            message: `Push sent: ${result.successCount}/${result.successCount + result.failureCount}`
          };
        }
      } catch (error) {
        console.error('Error processing push notification:', error);
        pushResult = { success: false, message: 'Push notification failed' };
      }
    }

    // Process Email Notification
    if (shouldSendEmail) {
      try {
        console.log('📧 EMAIL PROCESSING STARTED');
        console.log('📧 Notification ID:', notification.id);
        console.log('📧 User ID:', notification.user_id);
        console.log('📧 Channels:', notification.channels);
        console.log('📧 Notification Type:', notification.type);
        console.log('📧 Notification Title:', notification.title);
        
        // Get user's email from database
        console.log('📧 Fetching user data from database...');
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('email, name')
          .eq('id', notification.user_id)
          .single();

        console.log('📧 Database query result:', { userData, userError });

        if (userError || !userData?.email) {
          console.log('❌ EMAIL FAILED: No email found for user:', notification.user_id);
          console.log('❌ Database error:', userError);
          console.log('❌ User data:', userData);
          emailResult = { success: false, message: 'No email found for user' };
        } else {
          console.log('✅ User email found:', userData.email);
          console.log('✅ User name:', userData.name);
          console.log('📧 Sending email notification to:', userData.email);
          
          // Determine template name based on notification type
          const templateName = getTemplateNameFromType(notification.type);
          console.log('📧 Template name:', templateName);
          
          // Send email using template
          console.log('📧 Calling emailService.sendTemplateEmail...');
          const result = await emailService.sendTemplateEmail(
            userData.email,
            getEmailSubject(notification),
            {
              title: notification.title,
              body: notification.body,
              type: notification.type,
              priority: notification.priority,
              metadata: notification.metadata,
              user_name: userData.name
            },
            templateName
          );
          
          console.log('📧 Email service result:', result);
          
          if (result.success) {
            console.log('✅ EMAIL SENT SUCCESSFULLY:', result.messageId);
            emailResult = { success: true, message: `Email sent to ${userData.email}` };
          } else {
            console.log('❌ EMAIL SENDING FAILED:', result);
            emailResult = { success: false, message: 'Email sending failed' };
          }
        }
      } catch (error) {
        console.error('💥 EMAIL PROCESSING ERROR:', error);
        console.error('💥 Error stack:', error instanceof Error ? error.stack : 'No stack trace');
        emailResult = { success: false, message: 'Email notification failed' };
      }
    } else {
      console.log('📧 Email channel not enabled for this notification');
      console.log('📧 Channels:', notification.channels);
      console.log('📧 Should send email:', shouldSendEmail);
    }

    // Update notification status in database
    const overallSuccess = pushResult.success || emailResult.success;
    await supabase
      .from('notification')
      .update({ 
        delivery_status: overallSuccess ? 'sent' : 'failed',
        sent_at: new Date().toISOString()
      })
      .eq('id', notification.id);

    // Emit real-time notification via Socket.IO
    if (notification.user_id) {
      console.log(`🔌 [Socket] Emitting real-time notification to user ${notification.user_id}`);
      NotificationSocketService.emitNotification(notification.user_id, {
        id: notification.id,
        title: notification.title,
        body: notification.body,
        type: notification.type,
        metadata: notification.metadata,
        created_at: notification.created_at || new Date().toISOString()
      });
    }


    res.json({
      success: true,
      message: 'Notification processed',
      pushSent: pushResult.success,
      emailSent: emailResult.success,
      pushResult: pushResult,
      emailResult: emailResult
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

/**
 * Get template name based on notification type
 */
function getTemplateNameFromType(type: string): string {
  switch (type) {
    case 'lead_assigned':
      return 'lead_assigned';
    case 'lead_updated':
      return 'lead_updated';
    case 'lead_created':
      return 'lead_created';
    case 'user_created':
      return 'user_created';
    case 'user_approved':
      return 'user_approved';
    case 'permission_granted':
      return 'user_approved'; // Use same template as user_approved
    case 'integration_sync':
      return 'integration_sync';
    case 'task_reminder':
      return 'task_reminder';
    case 'system_alert':
      return 'system_alert';
    case 'organization_welcome':
      return 'organization_welcome';
    case 'message':
      return 'default'; // Use default template for general messages
    default:
      return 'default';
  }
}

/**
 * Get email subject based on notification type
 */
function getEmailSubject(notification: { title?: string; type?: string }): string {
  const baseSubject = notification.title || 'Maxpine CRM Notification';
  
  switch (notification.type) {
    case 'lead_assigned':
      return `New Lead Assigned: ${baseSubject}`;
    case 'lead_updated':
      return `Lead Updated: ${baseSubject}`;
    case 'lead_created':
      return `New Lead Received: ${baseSubject}`;
    case 'user_created':
      return `New User Created: ${baseSubject}`;
    case 'user_approved':
      return `User Approved: ${baseSubject}`;
    case 'permission_granted':
      return `Permission Granted: ${baseSubject}`;
    case 'integration_sync':
      return `Integration Sync: ${baseSubject}`;
    case 'task_reminder':
      return `Task Reminder: ${baseSubject}`;
    case 'system_alert':
      return `System Alert: ${baseSubject}`;
    case 'organization_welcome':
      return `Welcome to Maxpine CRM - ${baseSubject}`;
    case 'message':
      return baseSubject;
    default:
      return `Maxpine CRM: ${baseSubject}`;
  }
}

export default router;
