import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '@shared/types/user';
import { canAccessFeatureModule, canViewFeatureModule } from './featureAccess';
import { isSwitchedOff } from './permissions';
import { hasTeamVisibility } from './teamVisibility';

function isOrgOrAdmin(profile: CrmUserProfile): boolean {
  return profile.role === 'organization' || profile.role === 'administrator';
}

/** `viewPermissions` starts with the page's own permission: switched off, nobody in the organization opens it. */
function memberCanViewModule(
  profile: CrmUserProfile,
  feature: CRMFeature,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean,
  viewPermissions: OrganizationPermission[]
): boolean {
  if (!hasFeature(feature)) {
    return false;
  }
  if (profile.role === 'administrator') {
    return true;
  }
  if (isSwitchedOff(viewPermissions[0])) {
    return false;
  }
  if (profile.role === 'organization') {
    return true;
  }
  if (viewPermissions.some((p) => hasPermission(p))) {
    return true;
  }
  return canViewFeatureModule(feature, hasFeature, hasPermission);
}

function memberCanUseModule(
  profile: CrmUserProfile,
  feature: CRMFeature,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (isOrgOrAdmin(profile)) {
    return hasFeature(feature);
  }
  return canAccessFeatureModule(feature, hasFeature, hasPermission);
}

export function canUserViewLeads(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'leads', hasPermission, hasFeature, [
    'access_leads',
    'access_leads_readonly',
    'module_access_leads',
  ]);
}

export function canUserViewLeadProfile(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!canUserViewLeads(profile, hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_lead_profile');
  }
  return hasPermission('access_lead_profile');
}

export function canUserAssignLead(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!canUserViewLeads(profile, hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization' || profile.role === 'administrator') {
    return true;
  }
  const canInitiate =
    hasPermission('assign_lead') || hasPermission('access_leads');
  if (!canInitiate) {
    return false;
  }
  return hasTeamVisibility(profile);
}

export function canUserFilterLeadsByAgent(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return canUserViewLeads(profile, hasPermission, hasFeature);
  }
  if (!canUserAssignLead(profile, hasPermission, hasFeature)) {
    return false;
  }
  return hasTeamVisibility(profile);
}

export function canUserEditLead(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!canUserViewLeads(profile, hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization' || profile.role === 'manager') {
    return hasPermission('access_leads');
  }
  return hasPermission('access_leads');
}

export function canUserExportLeads(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!canUserViewLeads(profile, hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('export_leads');
  }
  return hasPermission('export_leads');
}

export function canUserViewOpenTasks(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'tasks', hasPermission, hasFeature, [
    'access_open_tasks',
    'module_access_tasks',
  ]);
}

export function canUserViewClosedTasks(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'tasks', hasPermission, hasFeature, [
    'access_closed_tasks',
    'module_access_tasks',
  ]);
}

export function canUserViewTaskPerformance(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean,
  options?: { hasTeamMembers?: boolean }
): boolean {
  if (!profile) return false;
  if (!hasFeature('tasks')) return false;

  if (profile.role === 'administrator') {
    return true;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_task_performance');
  }

  const hasTeam =
    options?.hasTeamMembers === true ||
    (options?.hasTeamMembers !== false && hasTeamVisibility(profile));

  if (!hasTeam) {
    return false;
  }

  return (
    hasPermission('access_task_performance') ||
    profile.role === 'manager' ||
    hasTeamVisibility(profile)
  );
}

export function canUserCreateTask(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!memberCanUseModule(profile, 'tasks', hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('create_task');
  }
  return hasPermission('create_task');
}

export function canUserViewCallHistory(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'calling', hasPermission, hasFeature, [
    'access_call_history',
    'module_access_calls',
  ]);
}

export function canUserViewCallerDesk(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'calling', hasPermission, hasFeature, [
    'access_caller_desk',
    'module_access_calls',
  ]);
}

export function canUserViewIvrWale(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  return canUserViewCallerDesk(profile, hasPermission, hasFeature);
}

export function canUserViewLiveCalls(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!hasFeature('calling')) return false;
  if (profile.role === 'administrator') return true;
  if (profile.role === 'organization') return !isSwitchedOff('access_live_calls');
  return hasPermission('access_live_calls');
}


/** Lead profile click-to-call: assigned owner or users with calling module access */
export function canUserClickToCallOnLead(
  profile: CrmUserProfile | null,
  leadAssignedTo: string | null | undefined,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean,
  can?: (module: string, action: string) => boolean
): boolean {
  if (!profile) return false;

  const hasCallingAccess =
    (can?.('calling', 'desk.view') ?? false) ||
    (can?.('calling', 'history.view') ?? false) ||
    hasPermission('module_access_calls') ||
    hasPermission('access_caller_desk') ||
    hasPermission('access_call_history');

  if (profile.role === 'organization' || profile.role === 'administrator') {
    return hasCallingAccess || memberCanViewModule(profile, 'calling', hasPermission, hasFeature, [
      'module_access_calls',
      'access_caller_desk',
      'access_call_history',
    ]);
  }

  if (leadAssignedTo && leadAssignedTo === profile.id) {
    return true;
  }

  return hasCallingAccess;
}

/** Progress deal stages on a lead (assigned owner or admin/organization). */
export function canUserProgressDealStage(
  profile: CrmUserProfile | null,
  leadAssignedTo: string | null | undefined,
  _can?: (module: string, action: string) => boolean
): boolean {
  if (!profile) return false;
  if (profile.role === 'organization' || profile.role === 'administrator') return true;
  return !!(leadAssignedTo && leadAssignedTo === profile.id);
}

/** Edit lead status on a lead (assigned owner or admin/organization). */
export function canUserEditLeadStatus(
  profile: CrmUserProfile | null,
  leadAssignedTo: string | null | undefined
): boolean {
  if (!profile) return false;
  if (profile.role === 'organization' || profile.role === 'administrator') return true;
  return !!(leadAssignedTo && leadAssignedTo === profile.id);
}

export function canUserViewDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  return memberCanViewModule(profile, 'deals', hasPermission, hasFeature, [
    'access_deals',
    'module_access_deals',
  ]);
}

export function canUserViewWonDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!memberCanUseModule(profile, 'deals', hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_won_deals');
  }
  return hasPermission('access_won_deals');
}

export function canUserViewLostDeals(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!memberCanUseModule(profile, 'deals', hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_lost_deals');
  }
  return hasPermission('access_lost_deals');
}

export function canUserViewReopenRequests(
  profile: CrmUserProfile | null,
  hasPermission: (permission: OrganizationPermission) => boolean,
  hasFeature: (feature: CRMFeature) => boolean
): boolean {
  if (!profile) return false;
  if (!memberCanUseModule(profile, 'deals', hasPermission, hasFeature)) {
    return false;
  }
  if (profile.role === 'organization') {
    return !isSwitchedOff('access_reopen_requests');
  }
  return hasPermission('access_reopen_requests');
}

/** True when the user owns this lead via assigned_to (any role). */
export function isAssignedLeadOwner(
  profile: CrmUserProfile | null | undefined,
  assignedTo: string | null | undefined
): boolean {
  return Boolean(profile?.id && assignedTo && profile.id === assignedTo);
}

/** Org/admin always; otherwise must be the assigned owner. */
export function canManageAssignedLeadRecord(
  profile: CrmUserProfile | null | undefined,
  assignedTo: string | null | undefined
): boolean {
  if (!profile) return false;
  if (profile.role === 'organization' || profile.role === 'administrator') {
    return true;
  }
  return isAssignedLeadOwner(profile, assignedTo);
}

/** Roles that can open any org/team lead without being the assignee. */
export function hasTeamWideLeadProfileAccess(role: string | undefined | null): boolean {
  return role === 'organization' || role === 'administrator' || role === 'manager' || role === 'channel_partner';
}

/** Auto-assign created leads when the creator has assign_lead permission. */
export function shouldAutoAssignLeadToCreator(
  hasPermission: (permission: OrganizationPermission) => boolean,
  profile?: CrmUserProfile | null
): boolean {
  if (profile?.role === 'organization') {
    return hasPermission('assign_leads_to_organization');
  }
  return hasPermission('assign_lead');
}
