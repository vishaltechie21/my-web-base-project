import { NotificationService } from '../services/notificationService'
import type { CreateNotificationRequest } from '../types/notification'
import { supabase } from '../lib/supabase'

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

export interface DealNotificationData {
  leadId: string
  leadName: string
  organizationId: string
  agentId?: string
  managerId?: string
  value?: number
}

export interface UnitNotificationData {
  projectId: string
  projectName: string
  unitNumber: string
  organizationId: string
  agentId?: string
  managerId?: string
  status: 'hold' | 'registry'
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Internal helper to find all relevant recipients for an organization event
 * (Organization + all its Managers + all Administrators)
 */
async function getOrganizationStakeholders(organizationId: string): Promise<string[]> {
  try {
    const [managersRes, adminsRes] = await Promise.all([
      supabase.from('users').select('id').eq('organization_id', organizationId).eq('role', 'manager').eq('status', 'active'),
      supabase.from('users').select('id').eq('role', 'administrator').eq('status', 'active')
    ])

    const recipients = new Set<string>([organizationId])
    
    if (managersRes.data) {
      managersRes.data.forEach((m: { id: string }) => recipients.add(m.id))
    }
    
    if (adminsRes.data) {
      adminsRes.data.forEach((a: { id: string }) => recipients.add(a.id))
    }

    return Array.from(recipients)
  } catch (error) {
    console.error('Error finding organization stakeholders:', error)
    return [organizationId]
  }
}

/**
 * Internal helper to find stakeholders for an agent-assigned artifact
 * (Agent + Manager + Organization)
 */
async function getAgentStakeholders(agentId: string, organizationId: string): Promise<string[]> {
  try {
    const { data: agent } = await supabase.from('users').select('parent_id').eq('id', agentId).single()
    const { data: admins } = await supabase.from('users').select('id').eq('role', 'administrator').eq('status', 'active')
    
    const recipients = new Set<string>([agentId, organizationId])
    
    if (agent?.parent_id) {
      recipients.add(agent.parent_id)
    }

    if (admins) {
      admins.forEach((a: { id: string }) => recipients.add(a.id))
    }
    
    return Array.from(recipients)
  } catch (error) {
    console.error('Error finding agent stakeholders:', error)
    return [agentId, organizationId]
  }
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
  }
}

/**
 * Send notifications for both the assigned user and organization
 */
export async function sendLeadAssignmentNotifications(assignmentData: LeadAssignmentData): Promise<void> {
  const recipients = await getAgentStakeholders(assignmentData.assignedToUserId, assignmentData.organizationId || '')
  
  const promises = recipients.map(userId => {
    const isPrimary = userId === assignmentData.assignedToUserId
    const notificationRequest: CreateNotificationRequest = {
      user_id: userId,
      title: isPrimary ? 'New Lead Assigned' : 'Lead Assignment Update',
      body: isPrimary 
        ? `You have been assigned a new lead: ${assignmentData.leadName}`
        : `Lead "${assignmentData.leadName}" has been assigned to ${assignmentData.assignedToUserName}`,
      type: 'lead_assigned',
      priority: isPrimary ? 'high' : 'normal',
      channels: isPrimary ? ['in_app', 'push', 'email'] : ['in_app', 'email'],
      lead_id: assignmentData.leadId,
      organization_id: assignmentData.organizationId,
      action_type: 'lead_assigned',
      metadata: {
        lead_name: assignmentData.leadName,
        assigned_to: assignmentData.assignedToUserName,
        assigned_by: assignmentData.assignedByUserName
      }
    }
    return NotificationService.createNotification(notificationRequest)
  })

  await Promise.all(promises)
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
 * Send notification to organization, managers, and admins when they receive a new lead
 */
export async function notifyNewLeadToOrganization(leadData: NewLeadData): Promise<void> {
  try {
    const recipients = await getOrganizationStakeholders(leadData.organizationId)
    
    const promises = recipients.map(userId => {
      const isOrg = userId === leadData.organizationId
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
        title: 'New Lead Received',
        body: isOrg 
          ? `You have received a new lead: ${leadData.leadName}`
          : `A new lead has arrived for your organization: ${leadData.leadName}`,
        type: 'lead_created',
        priority: 'high',
        channels: ['in_app', 'push', 'email'],
        lead_id: leadData.leadId,
        organization_id: leadData.organizationId,
        action_type: 'lead_created',
        metadata: {
          lead_name: leadData.leadName,
          lead_source: leadData.leadSource,
          creation_timestamp: new Date().toISOString()
        }
      }
      return NotificationService.createNotification(notificationRequest)
    })

    await Promise.all(promises)
    console.log(`✅ New lead notifications sent to stakeholders for org ${leadData.organizationId}`)
  } catch (error) {
    console.error('❌ Failed to send new lead notifications:', error)
  }
}

/**
 * Send notification to organization for bulk lead imports
 */
export async function notifyBulkLeadImport(importData: BulkImportData): Promise<void> {
  try {
    const recipients = await getOrganizationStakeholders(importData.organizationId)
    
    const promises = recipients.map(userId => {
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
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
      return NotificationService.createNotification(notificationRequest)
    })

    await Promise.all(promises)
    console.log(`✅ Bulk import notification sent for organization: ${importData.organizationName}`)
  } catch (error) {
    console.error('❌ Failed to send bulk import notification:', error)
  }
}

/**
 * Send notification to organization for ad platform lead sync
 */
export async function notifyAdPlatformLeadSync(syncData: AdPlatformSyncData): Promise<void> {
  try {
    const recipients = await getOrganizationStakeholders(syncData.organizationId)
    
    const promises = recipients.map(userId => {
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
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
      return NotificationService.createNotification(notificationRequest)
    })

    await Promise.all(promises)
    console.log(`✅ Ad platform sync notification sent for organization: ${syncData.organizationName}`)
  } catch (error) {
    console.error('❌ Failed to send ad platform sync notification:', error)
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
      channels: ['in_app', 'email'],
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
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

export async function sendNewLeadNotification(leadData: NewLeadData): Promise<void> {
  await notifyNewLeadToOrganization(leadData)
}

export async function sendBulkImportNotification(importData: BulkImportData): Promise<void> {
  await notifyBulkLeadImport(importData)
}

export async function sendAdPlatformSyncNotification(syncData: AdPlatformSyncData): Promise<void> {
  await notifyAdPlatformLeadSync(syncData)
}

export async function sendUserCreationNotification(userData: UserCreationData): Promise<void> {
  await Promise.all([
    notifyUserCreation(userData),
    notifyNewUserWelcome(userData)
  ])
}

export async function sendUserApprovalNotification(approvalData: UserApprovalData): Promise<void> {
  await notifyUserApproval(approvalData)
}

// ============================================================================
// ORGANIZATION WELCOME NOTIFICATIONS
// ============================================================================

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
  }
}

export async function sendOrganizationWelcomeNotification(welcomeData: OrganizationWelcomeData): Promise<void> {
  await notifyOrganizationWelcome(welcomeData)
}

// ============================================================================
// DEAL AND UNIT NOTIFICATIONS
// ============================================================================

/**
 * Notify stakeholders when a lead is converted to a deal
 */
export async function notifyDealConversion(data: DealNotificationData): Promise<void> {
  const recipients = await getAgentStakeholders(data.agentId || '', data.organizationId)
  
  const promises = recipients.map(userId => {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userId,
      title: 'Lead Converted to Deal',
      body: `Lead "${data.leadName}" has been successfully converted to a deal`,
      type: 'deal_created',
      priority: 'high',
      channels: ['in_app', 'push', 'email'],
      lead_id: data.leadId,
      organization_id: data.organizationId,
      action_type: 'deal_converted',
      metadata: {
        lead_name: data.leadName,
        deal_value: data.value,
        timestamp: new Date().toISOString()
      }
    }
    return NotificationService.createNotification(notificationRequest)
  })

  await Promise.all(promises)
}

/**
 * Notify stakeholders when a deal is closed won
 */
export async function notifyDealWon(data: DealNotificationData): Promise<void> {
  const recipients = await getAgentStakeholders(data.agentId || '', data.organizationId)
  
  const promises = recipients.map(userId => {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userId,
      title: 'Deal Won! 🎉',
      body: `Congratulations! Deal for "${data.leadName}" has been CLOSED WON!`,
      type: 'deal_won',
      priority: 'urgent',
      channels: ['in_app', 'push', 'email'],
      lead_id: data.leadId,
      organization_id: data.organizationId,
      action_type: 'deal_won',
      metadata: {
        lead_name: data.leadName,
        final_value: data.value,
        timestamp: new Date().toISOString()
      }
    }
    return NotificationService.createNotification(notificationRequest)
  })

  await Promise.all(promises)
}

/**
 * Notify stakeholders when a unit is booked or registered
 */
export async function notifyUnitEvent(data: UnitNotificationData): Promise<void> {
  const recipients = await getOrganizationStakeholders(data.organizationId)
  if (data.agentId) recipients.push(data.agentId)
  if (data.managerId && !recipients.includes(data.managerId)) recipients.push(data.managerId)

  const uniqueRecipients = Array.from(new Set(recipients))
  const isBooking = data.status === 'hold'

  const promises = uniqueRecipients.map(userId => {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userId,
      title: isBooking ? 'Unit Booked' : 'Unit Registered',
      body: `Unit ${data.unitNumber} in ${data.projectName} has been ${isBooking ? 'booked (Hold)' : 'registered'}`,
      type: isBooking ? 'unit_booked' : 'unit_registered',
      priority: 'high',
      channels: ['in_app', 'push', 'email'],
      organization_id: data.organizationId,
      action_type: isBooking ? 'unit_booked' : 'unit_registered',
      metadata: {
        unit_number: data.unitNumber,
        project_name: data.projectName,
        project_id: data.projectId,
        status: data.status,
        timestamp: new Date().toISOString()
      }
    }
    return NotificationService.createNotification(notificationRequest)
  })

  await Promise.all(promises)
}