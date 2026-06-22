import { supabase } from '../config/database.js';

export interface NewLeadNotificationData {
  leadId: string;
  leadName: string;
  leadSource: string;
  organizationId: string;
  organizationName?: string;
  leadEmail?: string;
  leadPhone?: string;
  leadCompany?: string;
  leadCity?: string;
  leadLocality?: string;
  project?: string;
  createdByUserId?: string;
  createdByUserName?: string;
}

export interface BulkImportNotificationData {
  organizationId: string;
  organizationName: string;
  leadCount: number;
}

export interface AdPlatformSyncNotificationData {
  organizationId: string;
  organizationName: string;
  platform: string;
  leadCount: number;
}

import { NotificationRecipientService } from './notificationRecipientService.js';

/**
 * Send notification to organization, managers, and admins when they receive a new lead
 */
export async function notifyNewLeadToOrganization(leadData: NewLeadNotificationData): Promise<void> {
  try {
    const recipients = await NotificationRecipientService.getNewLeadRecipients(leadData.organizationId);
    
    const promises = recipients.map(async (userId) => {
      const isOrg = userId === leadData.organizationId;
      const locationInfo = leadData.leadCity ? ` in ${leadData.leadCity}` : '';
      const sourceInfo = leadData.leadSource ? ` via ${leadData.leadSource}` : '';
      
      const notificationRequest = {
        user_id: userId,
        title: 'New Lead Received',
        body: isOrg 
          ? `New lead: ${leadData.leadName}${locationInfo}${sourceInfo}`
          : `A new lead has arrived: ${leadData.leadName}${locationInfo}${sourceInfo}`,
        type: 'lead_created',
        priority: 'high',
        channels: ['in_app', 'push', 'email'],
        lead_id: leadData.leadId,
        organization_id: leadData.organizationId,
        action_type: 'lead_created',
        metadata: {
          lead_name: leadData.leadName,
          lead_source: leadData.leadSource,
          lead_email: leadData.leadEmail,
          lead_phone: leadData.leadPhone,
          lead_company: leadData.leadCompany,
          lead_city: leadData.leadCity,
          lead_locality: leadData.leadLocality,
          project: leadData.project,
          organization_name: leadData.organizationName,
          created_by: leadData.createdByUserName,
          created_by_id: leadData.createdByUserId,
          creation_timestamp: new Date().toISOString()
        }
      };

      const { data, error } = await supabase
        .from('notification')
        .insert(notificationRequest)
        .select()
        .single();

      if (!error && data) {
        // Trigger push notification via webhook
        await triggerNotificationWebhook(data);
      }
    });

    await Promise.all(promises);
    console.log(`✅ New lead notifications sent to ${recipients.length} stakeholders for org ${leadData.organizationId}`);
  } catch (error) {
    console.error('❌ Failed to send new lead notifications:', error);
  }
}

/**
 * Send notification to organization for bulk lead imports
 */
export async function notifyBulkLeadImport(importData: BulkImportNotificationData): Promise<void> {
  try {
    const notificationRequest = {
      user_id: importData.organizationId,
      title: 'Bulk Lead Import Complete',
      body: `Successfully imported ${importData.leadCount} leads into your CRM`,
      type: 'lead_created',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      organization_id: importData.organizationId,
      action_type: 'bulk_import',
      metadata: {
        import_count: importData.leadCount,
        organization_name: importData.organizationName,
        import_timestamp: new Date().toISOString()
      }
    };

    const { data, error } = await supabase
      .from('notification')
      .insert(notificationRequest)
      .select()
      .single();

    if (error) {
      console.error('Failed to create bulk import notification:', error);
      return;
    }

    // Trigger push notification via webhook
    await triggerNotificationWebhook(data);

  } catch (error) {
    console.error('❌ Failed to send bulk import notification:', error);
    // Don't throw error to avoid breaking the import flow
  }
}

/**
 * Send notification for a new message in feedback thread
 */
export async function notifyNewFeedbackMessage(params: {
  feedbackId: string;
  feedbackTitle: string;
  messageContent: string;
  senderId: string;
  senderName: string;
  organizationId: string;
  recipientId: string | null;
  recipientType: string;
  originalSenderId: string;
}): Promise<void> {
  try {
    const { feedbackId, feedbackTitle, messageContent, senderId, senderName, organizationId, recipientId, recipientType, originalSenderId } = params;

    // Determine recipients
    let recipients: string[] = [];

    if (senderId === originalSenderId) {
      // User sent a message -> Notify Organization and its Managers
      recipients = await NotificationRecipientService.getOrgAndManagers(organizationId);
      
      // Also notify specific recipient if it's an individual
      if (recipientType === 'individual' && recipientId && !recipients.includes(recipientId)) {
        recipients.push(recipientId);
      }
    } else {
      // Admin/Manager sent a message -> Notify original sender
      recipients = [originalSenderId];
    }

    const promises = recipients.map(async (userId) => {
      if (userId === senderId) return; // Don't notify the sender

      const notificationRequest = {
        user_id: userId,
        title: `New Message: ${feedbackTitle}`,
        body: `${senderName}: ${messageContent.length > 100 ? messageContent.substring(0, 97) + '...' : messageContent}`,
        type: 'feedback_message',
        priority: 'high',
        channels: ['in_app', 'push', 'email'],
        organization_id: organizationId,
        action_type: 'feedback_message',
        metadata: {
          feedback_id: feedbackId,
          feedback_title: feedbackTitle,
          message_content: messageContent,
          sender_name: senderName,
          sender_id: senderId,
          timestamp: new Date().toISOString()
        }
      };

      const { data, error } = await supabase
        .from('notification')
        .insert(notificationRequest)
        .select()
        .single();

      if (!error && data) {
        await triggerNotificationWebhook(data);
      }
    });

    await Promise.all(promises);
  } catch (error) {
    console.error('❌ Failed to send feedback message notifications:', error);
  }
}

/**
 * Send notification to organization for ad platform lead sync
 */
export async function notifyAdPlatformLeadSync(syncData: AdPlatformSyncNotificationData): Promise<void> {
  try {
    const notificationRequest = {
      user_id: syncData.organizationId,
      title: `${syncData.platform} Lead Sync Complete`,
      body: `Successfully synced ${syncData.leadCount} leads from ${syncData.platform}`,
      type: 'integration_sync',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      organization_id: syncData.organizationId,
      action_type: 'ad_platform_sync',
      metadata: {
        platform: syncData.platform,
        sync_count: syncData.leadCount,
        organization_name: syncData.organizationName,
        sync_timestamp: new Date().toISOString()
      }
    };

    const { data, error } = await supabase
      .from('notification')
      .insert(notificationRequest)
      .select()
      .single();

    if (error) {
      console.error('Failed to create ad platform sync notification:', error);
      return;
    }

    // Trigger push notification via webhook
    await triggerNotificationWebhook(data);

  } catch (error) {
    console.error('❌ Failed to send ad platform sync notification:', error);
    // Don't throw error to avoid breaking the sync flow
  }
}

/**
 * Trigger notification webhook to send push notification
 */
async function triggerNotificationWebhook(notification: Record<string, unknown>): Promise<void> {
  try {
    const port = process.env.PORT || 3002;
    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL || `http://localhost:${port}/webhook/notification/process`;
    
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        notification: notification
      })
    });

    if (!response.ok) {
      console.error('Failed to trigger notification webhook:', response.status, response.statusText);
    } else {
    }
  } catch (error) {
    console.error('❌ Error triggering notification webhook:', error);
  }
}

/**
 * Notify agent and relevant stakeholders (Manager, Org, Admins) of a lead assignment.
 */
export async function notifyAgentOfAssignment(params: {
  agentId: string;
  leadId: string;
  leadName: string;
  organizationId: string;
  organizationName?: string;
  leadEmail?: string;
  leadPhone?: string;
  leadCompany?: string;
}) {
  try {
    const recipients = await NotificationRecipientService.getLeadAssignmentRecipients(params.agentId, params.organizationId);
    
    // Add administrators as well to lead assignment events
    const admins = await NotificationRecipientService.getAdmins();
    const allRecipients = new Set([...recipients, ...admins]);

    const promises = Array.from(allRecipients).map(async (userId) => {
      const isAgent = userId === params.agentId;
      const isOrg = userId === params.organizationId;
      
      const notificationRequest = {
        user_id: userId,
        title: isAgent ? 'New Lead Assigned' : 'Lead Assignment Update',
        body: isAgent 
          ? `A new lead "${params.leadName}" has been assigned to you.`
          : isOrg
            ? `Lead "${params.leadName}" has been assigned to an agent in your organization.`
            : `Lead "${params.leadName}" has been assigned to an agent.`,
        type: 'lead_assigned',
        priority: isAgent ? 'high' : 'normal',
        channels: ['in_app', 'push', 'email'],
        lead_id: params.leadId,
        organization_id: params.organizationId,
        action_type: 'lead_assigned',
        metadata: {
          lead_name: params.leadName,
          lead_email: params.leadEmail,
          lead_phone: params.leadPhone,
          lead_company: params.leadCompany,
          organization_name: params.organizationName,
          assigned_timestamp: new Date().toISOString()
        }
      };

      const { data, error } = await supabase
        .from('notification')
        .insert(notificationRequest)
        .select()
        .single();

      if (!error && data) {
        // Trigger push notification via webhook
        await triggerNotificationWebhook(data);
      }
    });

    await Promise.all(promises);

  } catch (error) {
    console.error('❌ Failed to notify stakeholders of assignment:', error);
  }
}