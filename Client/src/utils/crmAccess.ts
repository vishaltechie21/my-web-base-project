import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '../types/user';

/**
 * Checks if a user has access to the Leads module (table view)
 */
export function canUserViewLeads(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('leads');

  // Check for explicit lead permissions (bypass feature flag if needed for Trainer/Other role)
  const hasLeadPermission = hasPermission('access_leads') || hasPermission('access_leads_readonly');
  
  // If the user has explicit permission, they can access regardless of the organization-wide feature flag
  if (hasLeadPermission) return true;

  // Otherwise, fallback to checking the organization-wide feature flag
  return hasFeature('leads');
}

/**
 * Checks if a user has access to view detailed lead profiles
 */
export function canUserViewLeadProfile(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('leads');

  // Check for explicit lead profile permission
  const hasProfilePermission = hasPermission('access_lead_profile');
  
  // If the user has explicit profile permission, they can access
  if (hasProfilePermission) return true;

  // Fallback for roles that traditionally have profile access if they can view leads
  // and the leads feature is enabled
  const standardRoles = ['organization', 'manager', 'agent', 'independent_agent', 'channel_partner'];
  if (standardRoles.includes(profile.role) && hasFeature('leads')) {
    return true;
  }

  return false;
}

/**
 * Checks if a user has permission to assign/reassign leads
 */
export function canUserAssignLead(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('leads');

  // Standard roles that can always assign/reassign leads
  const administrativeRoles = ['organization', 'manager'];
  if (administrativeRoles.includes(profile.role)) return true;

  // If the user has full lead permission, they can perform lead actions
  // (Updated: readonly should NOT be able to assign/reassign)
  return hasPermission('access_leads');
}

/**
 * Whether the user can filter leads by agent (org/manager scope views).
 */
export function canUserFilterLeadsByAgent(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (['administrator', 'organization', 'manager', 'channel_partner'].includes(profile.role)) {
    return true;
  }
  return canUserAssignLead(profile, hasPermission, hasFeature);
}

/**
 * Checks if a user has permission to edit lead information
 */
export function canUserEditLead(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('leads');

  // Standard roles that can usually edit
  const administrativeRoles = ['organization', 'manager'];
  if (administrativeRoles.includes(profile.role)) return true;

  // Check for explicit lead permission (readonly is excluded)
  return hasPermission('access_leads');
}

/**
 * Checks if a user has permission to export lead data
 */
export function canUserExportLeads(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('leads');

  // Standard administrative roles can always export
  const administrativeRoles = ['organization', 'manager'];
  if (administrativeRoles.includes(profile.role)) return true;

  // Check for explicit export permission
  return hasPermission('export_leads');
}

/**
 * Checks if a user has access to view/manage open tasks
 */
export function canUserViewOpenTasks(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('tasks');

  // Organization and Manager roles always have access if the feature is enabled
  if (['organization', 'manager'].includes(profile.role) && hasFeature('tasks')) return true;

  // Check for explicit task permissions
  return hasPermission('access_open_tasks');
}

/**
 * Checks if a user has access to view closed task history
 */
export function canUserViewClosedTasks(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('tasks');

  // Organization and Manager roles always have access if the feature is enabled
  if (['organization', 'manager'].includes(profile.role) && hasFeature('tasks')) return true;

  // Check for explicit task permissions
  return hasPermission('access_closed_tasks');
}

/**
 * Checks if a user has access to view task performance analytics
 */
export function canUserViewTaskPerformance(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('tasks');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('tasks')) return true;

  // Check for explicit task performance permissions
  return hasPermission('access_task_performance');
}

/**
 * Checks if a user has access to create new tasks
 */
export function canUserCreateTask(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('tasks');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('tasks')) return true;

  // Check for explicit create task permissions
  return hasPermission('create_task');
}

/**
 * Checks if a user has access to Call History
 */
export function canUserViewCallHistory(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('calling');

  // Organization, Manager, and Agent roles always have access if feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('calling')) return true;

  // Check for explicit call permissions
  return hasPermission('access_call_history');
}

/**
 * Checks if a user has access to Caller Desk
 */
export function canUserViewCallerDesk(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('calling');

  // Organization, Manager, and Agent roles always have access if feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('calling')) return true;

  // Check for explicit call permissions
  return hasPermission('access_caller_desk');
}

/**
 * Checks if a user has access to IVRWale call logs
 */
export function canUserViewIvrWale(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('calling');

  // Organization, Manager, and Agent roles always have access if feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('calling')) return true;

  // Check for explicit call permissions
  return hasPermission('access_caller_desk');
}

/**
 * Checks if a user has access to view all active deals
 */
export function canUserViewDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('deals');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('deals')) return true;

  // Check for explicit deals permission
  return hasPermission('access_deals');
}

/**
 * Checks if a user has access to view won deals
 */
export function canUserViewWonDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('deals');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('deals')) return true;

  // Check for explicit won deals permission
  return hasPermission('access_won_deals');
}

/**
 * Checks if a user has access to view lost deals
 */
export function canUserViewLostDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('deals');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('deals')) return true;

  // Check for explicit lost deals permission
  return hasPermission('access_lost_deals');
}

/**
 * Checks if a user has access to view deal reopen requests
 */
export function canUserViewReopenRequests(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;

  // Administrators check features
  if (profile.role === 'administrator') return hasFeature('deals');

  // Organization, Manager, and Agent roles always have access if the feature is enabled
  if (['organization', 'manager', 'agent'].includes(profile.role) && hasFeature('deals')) return true;

  // Check for explicit reopen requests permission
  return hasPermission('access_reopen_requests');
}

