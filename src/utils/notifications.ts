import { NotificationService } from '../services/notificationService'
import type { CreateNotificationRequest } from '../types/notification'

/**
 * Comprehensive notification utilities for Maxpine CRM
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

export interface UserCreationData {
  userId: string
  userName: string
  userEmail: string
  userRole: string
  organizationId: string
  organizationName?: string
  createdByUserId: string
  createdByUserName: string
  parentId?: string
  parentName?: string
}

export interface UserApprovalData {
  userId: string
  userName: string
  userEmail: string
  userRole: string
  organizationId: string
  organizationName?: string
  approvedByUserId: string
  approvedByUserName: string
  previousStatus: string
  newStatus: string
}

export interface OrganizationWelcomeData {
  organizationId: string
  organizationName: string
  organizationEmail: string
  createdByUserId: string
  createdByUserName: string
}

export interface BulkAssignmentData {
  userId: string
  userName: string
  leadCount: number
  organizationId: string
  assignedByUserName: string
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

/**
 * Send bulk assignment notification to a user
 */
export async function notifyBulkAssignment(data: BulkAssignmentData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: data.userId,
      title: 'New Leads Assigned',
      body: `You have been assigned ${data.leadCount} new leads by ${data.assignedByUserName}`,
      type: 'lead_assigned',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      organization_id: data.organizationId,
      action_type: 'bulk_assignment',
      metadata: {
        count: data.leadCount,
        assigned_by: data.assignedByUserName,
        assignment_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Bulk assignment notification sent to ${data.userName}`)
  } catch (error) {
    console.error('❌ Failed to send bulk assignment notification:', error)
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
// USER MANAGEMENT NOTIFICATIONS
// ============================================================================

/**
 * Send notification to organization when a new user is created
 */
export async function notifyUserCreation(userData: UserCreationData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userData.organizationId,
      title: 'New User Created',
      body: `A new ${userData.userRole} "${userData.userName}" has been created in your organization`,
      type: 'user_created',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      organization_id: userData.organizationId,
      action_type: 'user_created',
      metadata: {
        user_name: userData.userName,
        user_email: userData.userEmail,
        user_role: userData.userRole,
        user_id: userData.userId,
        created_by: userData.createdByUserName,
        created_by_id: userData.createdByUserId,
        parent_name: userData.parentName,
        parent_id: userData.parentId,
        organization_name: userData.organizationName,
        creation_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ User creation notification sent to organization: ${userData.organizationName || userData.organizationId}`)
  } catch (error) {
    console.error('❌ Failed to send user creation notification:', error)
    // Don't throw error to avoid breaking the user creation flow
  }
}

/**
 * Send notification to organization when a user is approved/activated
 */
export async function notifyUserApproval(approvalData: UserApprovalData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: approvalData.organizationId,
      title: 'User Approved',
      body: `${approvalData.userRole} "${approvalData.userName}" has been approved and can now access the system`,
      type: 'user_approved',
      priority: 'normal',
      channels: ['in_app', 'push', 'email'],
      organization_id: approvalData.organizationId,
      action_type: 'user_approved',
      metadata: {
        user_name: approvalData.userName,
        user_email: approvalData.userEmail,
        user_role: approvalData.userRole,
        user_id: approvalData.userId,
        approved_by: approvalData.approvedByUserName,
        approved_by_id: approvalData.approvedByUserId,
        previous_status: approvalData.previousStatus,
        new_status: approvalData.newStatus,
        organization_name: approvalData.organizationName,
        approval_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ User approval notification sent to organization: ${approvalData.organizationName || approvalData.organizationId}`)
  } catch (error) {
    console.error('❌ Failed to send user approval notification:', error)
    // Don't throw error to avoid breaking the user approval flow
  }
}

/**
 * Send notification to the user themselves when they are created
 */
export async function notifyNewUserWelcome(userData: UserCreationData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userData.userId,
      title: 'Welcome to Maxpine CRM',
      body: `Welcome ${userData.userName}! Your ${userData.userRole} account has been created successfully.`,
      type: 'user_created',
      priority: 'normal',
      channels: ['in_app', 'email'], // No push notification for new users
      organization_id: userData.organizationId,
      action_type: 'user_welcome',
      metadata: {
        user_name: userData.userName,
        user_role: userData.userRole,
        organization_name: userData.organizationName,
        parent_name: userData.parentName,
        welcome_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Welcome notification sent to new user: ${userData.userName}`)
  } catch (error) {
    console.error('❌ Failed to send welcome notification:', error)
    // Don't throw error to avoid breaking the user creation flow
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

/**
 * Send notification for user creation (convenience function)
 */
export async function sendUserCreationNotification(userData: UserCreationData): Promise<void> {
  await Promise.all([
    notifyUserCreation(userData),
    notifyNewUserWelcome(userData)
  ])
}

/**
 * Send notification for user approval (convenience function)
 */
export async function sendUserApprovalNotification(approvalData: UserApprovalData): Promise<void> {
  await notifyUserApproval(approvalData)
}

// ============================================================================
// ORGANIZATION WELCOME NOTIFICATIONS
// ============================================================================

/**
 * Send welcome notification to new organization
 */
export async function notifyOrganizationWelcome(welcomeData: OrganizationWelcomeData): Promise<void> {
  try {
    const notificationRequest: CreateNotificationRequest = {
      user_id: welcomeData.organizationId,
      title: 'Welcome to Maxpine CRM',
      body: `Welcome ${welcomeData.organizationName}! Your organization account has been created successfully.`,
      type: 'user_created',
      priority: 'normal',
      channels: ['in_app', 'email'],
      organization_id: welcomeData.organizationId,
      action_type: 'organization_welcome',
      metadata: {
        organization_name: welcomeData.organizationName,
        organization_email: welcomeData.organizationEmail,
        created_by: welcomeData.createdByUserName,
        created_by_id: welcomeData.createdByUserId,
        welcome_timestamp: new Date().toISOString()
      }
    }

    await NotificationService.createNotification(notificationRequest)
    console.log(`✅ Organization welcome notification sent to: ${welcomeData.organizationName}`)
  } catch (error) {
    console.error('❌ Failed to send organization welcome notification:', error)
    // Don't throw error to avoid breaking the organization creation flow
  }
}

/**
 * Send welcome notification for organization creation (convenience function)
 */
export async function sendOrganizationWelcomeNotification(welcomeData: OrganizationWelcomeData): Promise<void> {
  await notifyOrganizationWelcome(welcomeData)
}