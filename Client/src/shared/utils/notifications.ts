import { NotificationService } from '@shared/api/notificationService'
import { UserService } from '@shared/api/userService'
import type { CreateNotificationRequest } from '@shared/types/notification'
import type { CrmUserProfile } from '@shared/types/user'

/**
 * Comprehensive notification utilities for Vishray CRM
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
  status: string
}

export interface LeadStatusChangeData {
  leadId: string
  leadName: string
  oldStatus: string
  newStatus: string
  agentId: string
  organizationId: string
  updatedById: string
  updatedByName: string
}

export interface LeadDeleteData {
  leadId: string
  leadName: string
  agentId: string
  organizationId: string
  deletedById: string
  deletedByName: string
}

export interface DealStageChangeData {
  leadId: string
  leadName: string
  oldStage: string
  newStage: string
  agentId: string
  organizationId: string
  updatedById: string
  updatedByName: string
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
    const [managers, admins] = await Promise.all([
      UserService.listUsers({ organization_id: organizationId, role: 'manager', status: 'active' }),
      UserService.listUsers({ role: 'administrator', status: 'active' })
    ])

    const recipients = new Set<string>([organizationId])
    
    if (managers) {
      managers.forEach((m: { id: string }) => recipients.add(m.id))
    }
    
    if (admins) {
      admins.forEach((a: { id: string }) => recipients.add(a.id))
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
    const agent = await UserService.getUserById(agentId)
    const admins = await UserService.listUsers({ role: 'administrator', status: 'active' })
    
    const recipients = new Set<string>()
    if (agentId?.trim()) recipients.add(agentId)
    if (organizationId?.trim()) recipients.add(organizationId)
    
    if (agent?.parent_id) {
      recipients.add(agent.parent_id)
    }

    if (admins) {
      admins.forEach((a: { id: string }) => recipients.add(a.id))
    }
    
    return Array.from(recipients)
  } catch (error) {
    console.error('Error finding agent stakeholders:', error)
    return [agentId, organizationId].filter((id) => Boolean(id?.trim()))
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
      title: 'Welcome to Vishray CRM',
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
      title: 'Welcome to Vishray CRM',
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
  const recipients = (await getAgentStakeholders(data.agentId || '', data.organizationId))
    .filter((id) => Boolean(id && id.trim()))

  const promises = recipients.map((userId) => {
    const notificationRequest: CreateNotificationRequest = {
      user_id: userId,
      title: 'Lead Converted to Deal',
      body: `Lead "${data.leadName}" has been successfully converted to a deal`,
      type: 'deal_created',
      priority: 'high',
      channels: ['in_app', 'push', 'email'],
      lead_id: data.leadId,
      organization_id: data.organizationId || undefined,
      action_type: 'deal_converted',
      metadata: {
        lead_name: data.leadName,
        deal_value: data.value,
        timestamp: new Date().toISOString()
      }
    }
    return NotificationService.createNotification(notificationRequest)
  })

  const results = await Promise.allSettled(promises)
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(`Failed to send deal conversion notification to ${recipients[index]}:`, result.reason)
    }
  })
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
/**
 * Helper to check if a user has inventory module/page access
 */
function hasInventoryPermission(user: CrmUserProfile): boolean {
  if (user.role === 'administrator' || user.role === 'organization') return true;
  
  const features = user.features || [];
  const permissions = user.permissions || [];
  
  return (
    features.includes('units') ||
    permissions.includes('module_access_inventory') ||
    permissions.includes('access_units_table_view') ||
    permissions.includes('access_units_grid_view')
  );
}

/**
 * Notify stakeholders and inventory-authorized users when a unit status changes
 */
export async function notifyUnitEvent(data: UnitNotificationData): Promise<void> {
  try {
    // Fetch all active users in the organization
    const orgUsers = await UserService.listUsers({
      organization_id: data.organizationId,
      status: 'active'
    });
    
    // Filter users who have inventory permission
    const recipients = orgUsers.filter(hasInventoryPermission).map(u => u.id);
    
    // Fetch global administrators
    const admins = await UserService.listUsers({ role: 'administrator', status: 'active' });
    if (admins) {
      admins.forEach(a => recipients.push(a.id));
    }
    
    // Include the direct agent and manager if specified
    if (data.agentId) recipients.push(data.agentId);
    if (data.managerId) recipients.push(data.managerId);
    
    // Include organization
    recipients.push(data.organizationId);
    
    const uniqueRecipients = Array.from(new Set(recipients));
    const isBooking = data.status === 'hold';
    
    const promises = uniqueRecipients.map(userId => {
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
        title: isBooking ? 'Unit Booked' : data.status === 'registry' ? 'Unit Registered' : 'Unit Status Changed',
        body: `Unit ${data.unitNumber} in "${data.projectName}" status has been updated to "${data.status}"`,
        type: 'unit_status_changed',
        priority: 'normal',
        channels: ['in_app', 'push', 'email'],
        organization_id: data.organizationId,
        action_type: 'unit_status_changed',
        metadata: {
          unit_number: data.unitNumber,
          project_name: data.projectName,
          project_id: data.projectId,
          status: data.status,
          timestamp: new Date().toISOString()
        }
      };
      return NotificationService.createNotification(notificationRequest);
    });
    
    await Promise.all(promises);
  } catch (error) {
    console.error('Failed to send unit status change notifications:', error);
  }
}

/**
 * Notify stakeholders when a lead's status is changed
 */
export async function notifyLeadStatusChange(data: LeadStatusChangeData): Promise<void> {
  try {
    const recipients = (await getAgentStakeholders(data.agentId, data.organizationId))
      .filter(id => id !== data.updatedById);
      
    const promises = recipients.map(userId => {
      const isAgent = userId === data.agentId;
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
        title: 'Lead Status Updated',
        body: isAgent
          ? `Your lead "${data.leadName}" status was updated from ${data.oldStatus} to ${data.newStatus} by ${data.updatedByName}`
          : `Lead "${data.leadName}" status was updated from ${data.oldStatus} to ${data.newStatus} by ${data.updatedByName}`,
        type: 'lead_status_changed',
        priority: 'normal',
        channels: ['in_app', 'push', 'email'],
        lead_id: data.leadId,
        organization_id: data.organizationId,
        action_type: 'lead_status_changed',
        metadata: {
          lead_name: data.leadName,
          old_status: data.oldStatus,
          new_status: data.newStatus,
          updated_by: data.updatedByName,
          timestamp: new Date().toISOString()
        }
      };
      return NotificationService.createNotification(notificationRequest);
    });
    
    await Promise.all(promises);
  } catch (error) {
    console.error('Failed to send lead status change notifications:', error);
  }
}

/**
 * Notify stakeholders when a lead is deleted
 */
export async function notifyLeadDelete(data: LeadDeleteData): Promise<void> {
  try {
    const recipients = (await getAgentStakeholders(data.agentId, data.organizationId))
      .filter(id => id !== data.deletedById);
      
    const promises = recipients.map(userId => {
      const isAgent = userId === data.agentId;
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
        title: 'Lead Deleted',
        body: isAgent
          ? `Your lead "${data.leadName}" has been deleted by ${data.deletedByName}`
          : `Lead "${data.leadName}" has been deleted by ${data.deletedByName}`,
        type: 'lead_deleted',
        priority: 'high',
        channels: ['in_app', 'push', 'email'],
        organization_id: data.organizationId,
        action_type: 'lead_deleted',
        metadata: {
          lead_name: data.leadName,
          deleted_by: data.deletedByName,
          timestamp: new Date().toISOString()
        }
      };
      return NotificationService.createNotification(notificationRequest);
    });
    
    await Promise.all(promises);
  } catch (error) {
    console.error('Failed to send lead delete notifications:', error);
  }
}

/**
 * Notify stakeholders when a deal stage changes
 */
export async function notifyDealStageChange(data: DealStageChangeData): Promise<void> {
  try {
    const recipients = (await getAgentStakeholders(data.agentId, data.organizationId))
      .filter(id => id !== data.updatedById);
      
    const promises = recipients.map(userId => {
      const isAgent = userId === data.agentId;
      const notificationRequest: CreateNotificationRequest = {
        user_id: userId,
        title: 'Deal Stage Updated',
        body: isAgent
          ? `Your deal for "${data.leadName}" stage was updated from ${data.oldStage} to ${data.newStage} by ${data.updatedByName}`
          : `Deal for "${data.leadName}" stage was updated from ${data.oldStage} to ${data.newStage} by ${data.updatedByName}`,
        type: 'deal_updated',
        priority: 'normal',
        channels: ['in_app', 'push', 'email'],
        lead_id: data.leadId,
        organization_id: data.organizationId,
        action_type: 'deal_updated',
        metadata: {
          lead_name: data.leadName,
          old_stage: data.oldStage,
          new_stage: data.newStage,
          updated_by: data.updatedByName,
          timestamp: new Date().toISOString()
        }
      };
      return NotificationService.createNotification(notificationRequest);
    });
    
    await Promise.all(promises);
  } catch (error) {
    console.error('Failed to send deal stage change notifications:', error);
  }
}
