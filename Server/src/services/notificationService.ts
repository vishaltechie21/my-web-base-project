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

/**
 * Send notification to organization when they receive a new lead
 */
export async function notifyNewLeadToOrganization(leadData: NewLeadNotificationData): Promise<void> {
  try {
    const notificationRequest = {
      user_id: leadData.organizationId,
      title: 'New Lead Received',
      body: `You have received a new lead: ${leadData.leadName} from ${leadData.leadSource}`,
      type: 'lead_created',
      priority: 'normal',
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

    if (error) {
      console.error('Failed to create notification:', error);
      return;
    }

    // Trigger push notification via webhook
    await triggerNotificationWebhook(data);

    console.log(`✅ New lead notification sent to organization: ${leadData.organizationName || leadData.organizationId}`);
  } catch (error) {
    console.error('❌ Failed to send new lead notification:', error);
    // Don't throw error to avoid breaking the lead creation flow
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

    console.log(`✅ Bulk import notification sent to organization: ${importData.organizationName}`);
  } catch (error) {
    console.error('❌ Failed to send bulk import notification:', error);
    // Don't throw error to avoid breaking the import flow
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

    console.log(`✅ Ad platform sync notification sent to organization: ${syncData.organizationName}`);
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
    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL || 'http://localhost:3002/webhook/notification/process';
    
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
      console.log('✅ Notification webhook triggered successfully');
    }
  } catch (error) {
    console.error('❌ Error triggering notification webhook:', error);
  }
}

/**
 * Notify a single agent that a lead was assigned to them.
 * This creates a notification row targeted at the agent and triggers the
 * same webhook used for organization notifications so all channels
 * (in_app, push, email) are processed by the notification webhook.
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
    const notificationRequest = {
      user_id: params.agentId,
      title: 'New Lead Assigned',
      body: `A new lead "${params.leadName}" has been assigned to you.`,
      type: 'lead_assigned',
      priority: 'high',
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

    if (error) {
      console.error('Failed to create agent assignment notification:', error);
      return;
    }

    // Trigger the webhook so the notification processor sends email/push
    await triggerNotificationWebhook(data);

    console.log(`✅ Agent assignment notification created for agent ${params.agentId}`);
  } catch (error) {
    console.error('❌ Failed to notify agent of assignment:', error);
  }
}