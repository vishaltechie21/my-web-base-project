import { NotificationService } from '../services/notificationService'
import type { CreateNotificationRequest } from '../types/notification'

/**
 * Comprehensive notification utilities for RushClick CRM
 * Handles all types of notifications: lead assignments, new leads, bulk imports, etc.
 */

// ============================================================================
// TYPES AND INTERFACES
// ============================================================================

export interface LeadAssignmentData {
  leadId: string
  leadName: string
  assignedToUserId: string
  assignedToUserName: string
  assignedToUserRole: string
  assignedByUserId: string
  assignedByUserName: string
  organizationId?: string
}

export interface NewLeadData {
  leadId: string
  leadName: string
  leadSource: string
  organizationId: string
  organizationName?: string
  leadEmail?: string
  leadPhone?: string
  leadCompany?: string
  createdByUserId?: string
  createdByUserName?: string
}

export interface BulkImportData {
  organizationId: string
  organizationName: string
  leadCount: number
}

export interface AdPlatformSyncData {
  organizationId: string
  organizationName: string
  platform: string
  leadCount: number
}

// ============================================================================
// LEAD ASSIGNMENT NOTIFICATIONS
// ============================================================================

/**
 * Send notification to the user who was assigned a lead
 */
export async function notifyLeadAssignment(assignmentData: LeadAssignmentData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: assignmentData.assignedToUserId,
      title: 'New Lead Assigned',
      body: `You have been assigned a new lead: ${assignmentData.leadName}`,
      type: 'lead_assigned',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      lead_id: assignmentData.leadId,
      organization_id: assignmentData.organizationId,
      action_type: 'lead_assigned',
      metadata: {
        lead_name: assignmentData.leadName,
        assigned_by: assignmentData.assignedByUserName,
        assigned_by_id: assignmentData.assignedByUserId,
        assigned_to_role: assignmentData.assignedToUserRole,
        assignment_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Lead assignment notification sent to ${assignmentData.assignedToUserName}`)
  } catch (error) {
    console.error('❌ Failed to send lead assignment notification:', error)
    // Don't throw error to avoid breaking the lead assignment flow
  }
}

/**
 * Send notification to organization when a lead is assigned to their agent/manager
 */
export async function notifyOrganizationLeadAssignment(assignmentData: LeadAssignmentData): Promise<void> {
  if (!assignmentData.organizationId) return

  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: assignmentData.organizationId,
      title: 'Lead Assignment Update',
      body: `Lead "${assignmentData.leadName}" has been assigned to ${assignmentData.assignedToUserName} (${assignmentData.assignedToUserRole})`,
      type: 'lead_assigned',
      priority: 'normal',
      channels: ['in_app', 'email'],
      lead_id: assignmentData.leadId,
      organization_id: assignmentData.organizationId,
      action_type: 'lead_assigned',
      metadata: {
        lead_name: assignmentData.leadName,
        assigned_to: assignmentData.assignedToUserName,
        assigned_to_id: assignmentData.assignedToUserId,
        assigned_to_role: assignmentData.assignedToUserRole,
        assigned_by: assignmentData.assignedByUserName,
        assigned_by_id: assignmentData.assignedByUserId,
        assignment_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Organization notification sent for lead assignment to ${assignmentData.assignedToUserName}`)
  } catch (error) {
    console.error('❌ Failed to send organization lead assignment notification:', error)
    // Don't throw error to avoid breaking the lead assignment flow
  }
}

/**
 * Send notifications for both the assigned user and organization
 */
export async function sendLeadAssignmentNotifications(assignmentData: LeadAssignmentData): Promise<void> {
  // Send notification to the assigned user
  await notifyLeadAssignment(assignmentData)
  
  // Send notification to the organization (if different from assigned user)
  if (assignmentData.organizationId && assignmentData.organizationId !== assignmentData.assignedToUserId) {
    await notifyOrganizationLeadAssignment(assignmentData)
  }
}

// ============================================================================
// NEW LEAD NOTIFICATIONS
// ============================================================================

/**
 * Send notification to organization when they receive a new lead
 */
export async function notifyNewLeadToOrganization(leadData: NewLeadData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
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
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ New lead notification sent to organization: ${leadData.organizationName || leadData.organizationId}`)
  } catch (error) {
    console.error('❌ Failed to send new lead notification:', error)
    // Don't throw error to avoid breaking the lead creation flow
  }
}

/**
 * Send notification to organization for bulk lead imports
 */
export async function notifyBulkLeadImport(importData: BulkImportData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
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
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Bulk import notification sent to organization: ${importData.organizationName}`)
  } catch (error) {
    console.error('❌ Failed to send bulk import notification:', error)
    // Don't throw error to avoid breaking the import flow
  }
}

/**
 * Send notification to organization for ad platform lead sync
 */
export async function notifyAdPlatformLeadSync(syncData: AdPlatformSyncData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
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
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Ad platform sync notification sent to organization: ${syncData.organizationName}`)
  } catch (error) {
    console.error('❌ Failed to send ad platform sync notification:', error)
    // Don't throw error to avoid breaking the sync flow
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Send notification for a single new lead (convenience function)
 */
export async function sendNewLeadNotification(leadData: NewLeadData): Promise<void> {
  await notifyNewLeadToOrganization(leadData)
}

/**
 * Send notification for bulk import (convenience function)
 */
export async function sendBulkImportNotification(importData: BulkImportData): Promise<void> {
  await notifyBulkLeadImport(importData)
}

/**
 * Send notification for ad platform sync (convenience function)
 */
export async function sendAdPlatformSyncNotification(syncData: AdPlatformSyncData): Promise<void> {
  await notifyAdPlatformLeadSync(syncData)
}
