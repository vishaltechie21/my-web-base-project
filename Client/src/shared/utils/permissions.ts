import type { OrganizationPermission, CrmUserProfile, CRMFeature } from '@shared/types/user'
import { SessionContextApi } from '@core/auth/sessionContextService'
import { resolveMemberEntitlements } from './roleEntitlementDefaults'
import { getCachedOrganizationFeatures, validateFeatures, checkFeatureMatching } from './features'

type InternalMemberRole = 'hr' | 'manager' | 'agent' | 'other'

function asInternalMemberRole(user: CrmUserProfile): InternalMemberRole | null {
  const role = user.role
  if (role === 'hr' || role === 'manager' || role === 'agent' || role === 'other') {
    return role
  }
  if (user.system_role === 'user') {
    return 'other'
  }
  return null
}

// Re-export OrganizationPermission for use in other modules
export type { OrganizationPermission }

// Permission descriptions for UI
export const PERMISSION_DESCRIPTIONS: Record<OrganizationPermission, string> = {
  transfer_agents: 'Transfer agents to a different manager',
  delete_managers: 'Delete managers from the organization',
  delete_agents: 'Delete agents from the organization',
  assign_lead: 'Allow lead to be assigned to this user and allow them to view their assigned leads',
  assign_leads_to_organization: 'Allow assigning leads to the Organization user',
  add_managers: 'Add managers to the organization',
  add_agents: 'Add agents to the organization',
  create_employees: 'Create new employee profiles',
  view_employees: 'View employee information',
  edit_employees: 'Edit employee information',
  delete_employees: 'Delete employees from the organization',
  manage_attendance: 'Manage and mark employee attendance (including manual entries)',
  manage_manual_attendance: 'Mark and update manual attendance records',
  approve_leaves: 'Approve or reject leave requests',
  manage_performance: 'Manage employee performance and KPIs',
  manage_documents: 'Manage employee documents',
  manage_onboarding: 'Manage employee onboarding process',
  manage_offboarding: 'Manage employee offboarding process',
  configure_payroll: 'Configure payroll integrations',
  manage_payroll_management: 'Enable Payroll Management dashboard access',
  view_payroll: 'View payroll records and payroll summaries',
  generate_payroll: 'Generate payroll for selected month and employees',
  approve_payroll_admin: 'Approve payroll at admin level',
  approve_payroll_org: 'Approve payroll at organization level',
  configure_biometric: 'Configure biometric attendance devices',
  manage_hr_tasks: 'Create, delete, and update HRMS tasks and statuses',
  manage_departments: 'Create department management',
  view_previous_month_attendance: 'Allow employees to see their previous month attendance',
  access_leads: 'Access Leads page and view leads list',
  access_leads_readonly: 'Read-only access to Leads page (view only)',
  access_lead_profile: 'Access to view detailed lead profile and timeline',
  access_open_tasks: 'Access to view and manage open tasks',
  access_closed_tasks: 'Access to view closed task history',
  access_task_performance: 'Access to view task performance analytics',
  access_call_history: 'Access to view call logs and history',
  access_caller_desk: 'Access to Caller Desk for making and receiving calls',
  access_live_calls: 'Access to View Live Calls page',
  export_leads: 'Allow exporting lead data to CSV/Excel',
  export_calls: 'Allow exporting call history data',
  export_tasks: 'Allow exporting task and performance data',
  export_deals: 'Allow exporting deal data',
  manage_assignment_rules: 'Create and manage lead assignment rules',
  access_deals: 'Access to view and manage active deals',
  access_won_deals: 'Access to view won deals history',
  access_lost_deals: 'Access to view lost deals history',
  access_reopen_requests: 'Access to view and manage deal reopen requests',
  create_task: 'Allow creating new tasks on leads and deals',
  recruitment: 'Manage job applications and recruitment',
  access_agent_filter: 'Allow to view agent filter with CallerDesk availability active',
  access_agent_filter_leads: 'Allow to view agent filter in Leads with CallerDesk availability active',
  access_agent_filter_tasks: 'Allow to view agent filter in Tasks with CallerDesk availability active',
  access_agent_filter_calls: 'Allow to view agent filter in Calls with CallerDesk availability active',
  access_agent_filter_deals: 'Allow to view agent filter in Deals with CallerDesk availability active',
  view_plot_available: 'Allow viewing Available unit blocks on the grid/list',
  view_tooltip_available: 'Allow viewing Available units details and tooltip',
  edit_unit_available: 'Allow updating Available unit details',
  edit_timeline_available: 'Allow editing Available unit timeline events',
  view_plot_hold: 'Allow viewing On Hold unit blocks on the grid/list',
  view_tooltip_hold: 'Allow viewing On Hold units details and tooltip',
  edit_unit_hold: 'Allow updating On Hold unit details',
  edit_timeline_hold: 'Allow editing On Hold unit timeline events',
  view_plot_strong_hold: 'Allow viewing Strong Hold unit blocks on the grid/list',
  view_tooltip_strong_hold: 'Allow viewing Strong Hold units details and tooltip',
  edit_unit_strong_hold: 'Allow updating Strong Hold unit details',
  edit_timeline_strong_hold: 'Allow editing Strong Hold unit timeline events',
  view_plot_sold: 'Allow viewing Booked unit blocks on the grid/list',
  view_tooltip_sold: 'Allow viewing Booked units details and tooltip',
  edit_unit_sold: 'Allow updating Booked unit details',
  edit_timeline_sold: 'Allow editing Booked unit timeline events',
  view_plot_registry: 'Allow viewing Registered unit blocks on the grid/list',
  view_tooltip_registry: 'Allow viewing Registered units details and tooltip',
  edit_unit_registry: 'Allow updating Registered unit details',
  edit_timeline_registry: 'Allow editing Registered unit timeline events',
  view_plot_resell: 'Allow viewing Resell unit blocks on the grid/list',
  view_tooltip_resell: 'Allow viewing Resell units details and tooltip',
  edit_unit_resell: 'Allow updating Resell unit details',
  edit_timeline_resell: 'Allow editing Resell unit timeline events',
  can_export_units: 'Allow exporting unit details to Excel',
  access_units_table_view: 'Allow table/list view access to projects/units',
  access_units_grid_view: 'Allow grid/full-page view access to projects/units',
  view_own_held_units: 'Only view units held by oneself',
  view_own_strong_held_units: 'Only view units strong-held by oneself',
  view_own_booked_units: 'Only view units booked (sold) by oneself',
  change_unit_status_via_deal_stages: 'Allow changing unit status via deal stages',
  module_access_leads: 'Allow access to Leads module',
  module_access_deals: 'Allow access to Deal Management module',
  module_access_calls: 'Allow access to Call Management module',
  module_access_tasks: 'Allow access to Task Management module',
  module_access_inventory: 'Allow access to Inventory module',
  module_access_team: 'Allow access to Team Management module',
  module_access_hrms: 'Allow access to HRMS module',
  access_whatsapp: 'Access WhatsApp Integration page',
  access_google_ads: 'Access Google Ads Integration page',
  access_ad_platforms: 'Access Ad Platforms page',
  access_calling_platforms: 'Access Calling Platforms page',
  access_website_integrations: 'Access Website Integrations page',
  access_webhook_integrations: 'Access Webhook Integrations page',
  can_see_overdue_price: 'Allow viewing Overdue Price Units page',
  view_only_added_units: 'Only view added unit boxes (hides empty slots and compacts layout)',
  view_unit_timeline: 'Allow viewing unit history and timeline events',
  can_add_projects: 'Allow creating projects',
  can_edit_projects: 'Allow editing projects',
  edit_profile: 'Edit employee profile details',
  status_change: 'Change employee status',
  reporting_manager: 'Assign or change reporting manager',
  working_shift: 'Configure and assign working shifts',
  working_days: 'Configure and assign working day plans',
  receive_leave: 'Receive and accept leave requests',
  accept_leave_request: 'Approve or reject leave requests (Approve/Reject buttons access)',
  delete_document_btn: 'Delete document button access',
  delete_lead_btn: 'Delete lead button access',
  create_department_btn: 'Create department button access',
  available_for_calls: 'Available for calls (Show/hide the call button on lead profiles)',
  edit_deal_stages: 'Edit deal stages (Allow progressing deal stages)',
  edit_lead_status: 'Edit lead status (Allow updating the lead status dropdown)',
  create_hr_tasks: 'Create new HRMS tasks',
  change_team_password: 'Change password of team members',
  access_team_sessions: 'View active sessions for yourself and your visible team',
  revoke_team_sessions: 'Revoke active sessions for users in your visible team',
  access_performance_reports: 'View performance reports for yourself and your visible team',
  access_inventory_dashboard: 'View Inventory Dashboard for your assigned projects',
  module_access_support_tickets: 'Allow access to Support Tickets module',
  access_support_tickets: 'View all support tickets in organization (like organization role)',
  create_support_ticket: 'Allow creating new support tickets',
  resolve_support_ticket: 'Allow changing ticket status (in progress, resolved, closed, etc.)',
  access_all_org_agents_booked_by: 'Show all assign users in Units and Projects',
}

export const CRM_PERMISSIONS: OrganizationPermission[] = [
  'access_leads',
  'assign_lead',
  'assign_leads_to_organization',
  'access_leads_readonly',
  'access_lead_profile',
  'delete_lead_btn',
  'access_open_tasks',
  'access_closed_tasks',
  'access_task_performance',
  'access_call_history',
  'access_caller_desk',
  'access_live_calls',
  'export_leads',
  'export_calls',
  'export_tasks',
  'export_deals',
  'manage_assignment_rules',
  'access_deals',
  'access_won_deals',
  'access_lost_deals',
  'access_reopen_requests',
  'create_task',
  'access_agent_filter',
  'access_agent_filter_leads',
  'access_agent_filter_tasks',
  'access_agent_filter_calls',
  'access_agent_filter_deals',
  'view_plot_available',
  'view_tooltip_available',
  'edit_unit_available',
  'edit_timeline_available',
  'view_plot_hold',
  'view_tooltip_hold',
  'edit_unit_hold',
  'edit_timeline_hold',
  'view_plot_strong_hold',
  'view_tooltip_strong_hold',
  'edit_unit_strong_hold',
  'edit_timeline_strong_hold',
  'view_plot_sold',
  'view_tooltip_sold',
  'edit_unit_sold',
  'edit_timeline_sold',
  'view_plot_registry',
  'view_tooltip_registry',
  'edit_unit_registry',
  'edit_timeline_registry',
  'view_plot_resell',
  'view_tooltip_resell',
  'edit_unit_resell',
  'edit_timeline_resell',
  'can_export_units',
  'access_units_grid_view',
  'view_own_held_units',
  'view_own_strong_held_units',
  'view_own_booked_units',
  'change_unit_status_via_deal_stages',
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
  'module_access_hrms',
  'access_whatsapp',
  'access_google_ads',
  'access_ad_platforms',
  'access_calling_platforms',
  'access_website_integrations',
  'access_webhook_integrations',
  'can_see_overdue_price',
  'view_only_added_units',
  'view_unit_timeline',
  'can_add_projects',
  'can_edit_projects',
  'available_for_calls',
  'edit_deal_stages',
  'edit_lead_status',
  'access_team_sessions',
  'revoke_team_sessions',
  'access_performance_reports',
  'access_inventory_dashboard',
  'module_access_support_tickets',
  'access_support_tickets',
  'create_support_ticket',
  'resolve_support_ticket',
  'access_all_org_agents_booked_by',
]

export const CORE_PERMISSIONS: OrganizationPermission[] = [
  'add_managers',
  'add_agents',
  'delete_managers',
  'delete_agents',
  'transfer_agents',
]

export const PERMISSION_TO_FEATURE_MAP: Partial<Record<OrganizationPermission, CRMFeature>> = {
  transfer_agents: 'team_management',
  delete_managers: 'team_management',
  delete_agents: 'team_management',
  assign_lead: 'leads',
  add_managers: 'team_management',
  add_agents: 'team_management',
  create_employees: 'hrms_employees',
  view_employees: 'hrms_employees',
  edit_employees: 'hrms_employees',
  delete_employees: 'hrms_employees',
  edit_profile: 'hrms_employees',
  status_change: 'hrms_employees',
  reporting_manager: 'hrms_employees',
  working_shift: 'hrms_employees',
  working_days: 'hrms_employees',
  manage_attendance: 'hrms_attendance',
  manage_manual_attendance: 'hrms_attendance',
  configure_biometric: 'hrms_attendance',
  view_previous_month_attendance: 'hrms_attendance',
  approve_leaves: 'hrms_leaves',
  receive_leave: 'hrms_leaves',
  accept_leave_request: 'hrms_leaves',
  manage_performance: 'hrms_performance',
  manage_documents: 'hrms_documents',
  delete_document_btn: 'hrms_documents',
  manage_hr_tasks: 'hrms_tasks',
  create_hr_tasks: 'hrms_tasks',
  change_team_password: 'hrms_employees',
  recruitment: 'hrms_recruitment',
  manage_onboarding: 'hrms_onboarding',
  manage_offboarding: 'hrms_onboarding',
  manage_departments: 'hrms_departments',
  create_department_btn: 'hrms_departments',
  manage_payroll_management: 'hrms_payroll',
  configure_payroll: 'hrms_payroll',
  view_payroll: 'hrms_payroll',
  generate_payroll: 'hrms_payroll',
  approve_payroll_org: 'hrms_payroll',
  approve_payroll_admin: 'hrms_payroll',
  access_leads: 'leads',
  assign_leads_to_organization: 'leads',
  access_leads_readonly: 'leads',
  access_lead_profile: 'leads',
  delete_lead_btn: 'leads',
  export_leads: 'leads',
  access_deals: 'deals',
  access_won_deals: 'deals',
  access_lost_deals: 'deals',
  access_reopen_requests: 'deals',
  export_deals: 'deals',
  access_open_tasks: 'tasks',
  access_closed_tasks: 'tasks',
  access_task_performance: 'tasks',
  create_task: 'tasks',
  export_tasks: 'tasks',
  access_call_history: 'calling',
  access_caller_desk: 'calling',
  access_live_calls: 'calling',
  export_calls: 'calling',
  manage_assignment_rules: 'assignment_rules',
  access_agent_filter: 'calling',
  access_agent_filter_leads: 'leads',
  access_agent_filter_tasks: 'tasks',
  access_agent_filter_calls: 'calling',
  access_agent_filter_deals: 'deals',
  view_plot_available: 'units',
  view_tooltip_available: 'units',
  edit_unit_available: 'units',
  edit_timeline_available: 'units',
  view_plot_hold: 'units',
  view_tooltip_hold: 'units',
  edit_unit_hold: 'units',
  edit_timeline_hold: 'units',
  view_plot_strong_hold: 'units',
  view_tooltip_strong_hold: 'units',
  edit_unit_strong_hold: 'units',
  edit_timeline_strong_hold: 'units',
  view_plot_sold: 'units',
  view_tooltip_sold: 'units',
  edit_unit_sold: 'units',
  edit_timeline_sold: 'units',
  view_plot_registry: 'units',
  view_tooltip_registry: 'units',
  edit_unit_registry: 'units',
  edit_timeline_registry: 'units',
  view_plot_resell: 'units',
  view_tooltip_resell: 'units',
  edit_unit_resell: 'units',
  edit_timeline_resell: 'units',
  can_export_units: 'units',
  access_units_grid_view: 'units',
  view_own_held_units: 'units',
  view_own_strong_held_units: 'units',
  view_own_booked_units: 'units',
  change_unit_status_via_deal_stages: 'units',
  access_all_org_agents_booked_by: 'units',
  module_access_leads: 'leads',
  module_access_deals: 'deals',
  module_access_calls: 'calling',
  module_access_tasks: 'tasks',
  module_access_inventory: 'units',
  module_access_team: 'team_management',
  module_access_hrms: 'hrms',
  access_whatsapp: 'integrations',
  access_google_ads: 'integrations',
  access_ad_platforms: 'integrations',
  access_calling_platforms: 'integrations',
  access_website_integrations: 'integrations',
  access_webhook_integrations: 'integrations',
  can_see_overdue_price: 'units',
  view_only_added_units: 'units',
  view_unit_timeline: 'units',
  can_add_projects: 'units',
  can_edit_projects: 'units',
  available_for_calls: 'leads',
  edit_lead_status: 'leads',
  edit_deal_stages: 'deals',
  module_access_support_tickets: 'support_tickets',
  access_support_tickets: 'support_tickets',
  create_support_ticket: 'support_tickets',
  resolve_support_ticket: 'support_tickets',
  // Session permissions are standalone — grantable without enabling the Team Management module.
}

export function getRequiredFeatureForPermission(
  permission: OrganizationPermission
): CRMFeature | null {
  return PERMISSION_TO_FEATURE_MAP[permission] ?? null
}

export function isPermissionAvailableForFeatures(
  permission: OrganizationPermission,
  selectedFeatures: CRMFeature[]
): boolean {
  const requiredFeature = getRequiredFeatureForPermission(permission)
  if (!requiredFeature) {
    return true
  }
  return checkFeatureMatching(selectedFeatures, requiredFeature)
}

export function stripPermissionsForFeatures(
  permissions: OrganizationPermission[],
  selectedFeatures: CRMFeature[]
): OrganizationPermission[] {
  return permissions.filter((permission) =>
    isPermissionAvailableForFeatures(permission, selectedFeatures)
  )
}

export function getPermissionsForFeature(feature: CRMFeature): OrganizationPermission[] {
  return (Object.entries(PERMISSION_TO_FEATURE_MAP) as Array<[OrganizationPermission, CRMFeature]>)
    .filter(([, mappedFeature]) => mappedFeature === feature)
    .map(([permission]) => permission)
}

export const HRMS_PERMISSIONS: OrganizationPermission[] = [
  'create_employees',
  'view_employees',
  'edit_employees',
  'delete_employees',
  'manage_attendance',
  'manage_manual_attendance',
  'approve_leaves',
  'manage_performance',
  'manage_documents',
  'manage_onboarding',
  'manage_offboarding',
  'configure_payroll',
  'manage_payroll_management',
  'configure_biometric',
  'manage_hr_tasks',
  'manage_departments',
  'recruitment',
  'view_previous_month_attendance',
  'edit_profile',
  'status_change',
  'reporting_manager',
  'working_shift',
  'working_days',
  'receive_leave',
  'accept_leave_request',
  'delete_document_btn',
  'create_department_btn',
  'create_hr_tasks',
  'change_team_password'
]

// Cache for organization permissions to avoid repeated DB calls
const organizationPermissionsCache = new Map<string, { permissions: OrganizationPermission[], timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

// Get organization permissions from database with caching
async function getOrganizationPermissions(organizationId: string | null): Promise<OrganizationPermission[]> {
  if (!organizationId) return []

  // Check cache first
  const cached = organizationPermissionsCache.get(organizationId)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.permissions
  }

  try {
    const raw = await SessionContextApi.getOrganizationPermissions(organizationId)
    const asStrings = (Array.isArray(raw) ? raw : []).map((p) => String(p))
    const permissions = validatePermissions(asStrings) as OrganizationPermission[]

    // Update cache
    organizationPermissionsCache.set(organizationId, {
      permissions,
      timestamp: Date.now()
    })

    return permissions
  } catch (error) {
    console.error('Error fetching organization permissions:', error)
    return []
  }
}

// Clear cache for a specific organization
export function clearOrganizationPermissionsCache(organizationId: string) {
  organizationPermissionsCache.delete(organizationId)
}

// Clear all permission caches
export function clearAllPermissionCaches() {
  organizationPermissionsCache.clear()
}

function getCachedOrganizationPermissions(organizationId: string | null): OrganizationPermission[] {
  if (!organizationId) {
    return []
  }
  const cached = organizationPermissionsCache.get(organizationId)
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.permissions
  }
  return []
}

/** Resolved permissions for a user (sync). Uses role defaults + org cache when profile rows are incomplete. */
export function getEffectivePermissionsSync(user: CrmUserProfile): OrganizationPermission[] {
  if (user.role === 'organization') {
    return validatePermissions((user.permissions ?? []).map(String))
  }

  if (user.role === 'hr') {
    const orgId = user.organization_id
    return resolveMemberEntitlements({
      role: 'hr',
      orgPermissions: getCachedOrganizationPermissions(orgId),
      orgFeatures: ['hrms'],
      userPermissions: (user.permissions ?? null) as OrganizationPermission[] | null,
      userFeatures: (user.features ?? null) as CRMFeature[] | null,
    }).permissions
  }

  const memberRole = asInternalMemberRole(user)
  if (!memberRole) {
    return validatePermissions((user.permissions ?? []).map(String))
  }

  const orgId = user.organization_id
  const resolved = resolveMemberEntitlements({
    role: memberRole,
    orgPermissions: getCachedOrganizationPermissions(orgId),
    orgFeatures: orgId ? getCachedOrganizationFeatures(orgId) : [],
    userPermissions: (user.permissions ?? null) as OrganizationPermission[] | null,
    userFeatures: (user.features ?? null) as CRMFeature[] | null,
  })

  return validatePermissions(resolved.permissions.map(String))
}

export async function hasPermission(
  user: CrmUserProfile | null,
  permission: OrganizationPermission
): Promise<boolean> {
  if (!user) {
    return false
  }

  if (user.role === 'administrator') {
    return false
  }

  const effectivePermissions = await getUserPermissions(user)
  return effectivePermissions.includes(permission)
}

/**
 * Synchronous permission check.
 * @param effectivePermissions Pre-resolved list from PermissionProvider or getUserPermissions.
 */
export function hasPermissionSync(
  user: CrmUserProfile | null,
  permission: OrganizationPermission,
  effectivePermissions?: OrganizationPermission[]
): boolean {
  if (!user) {
    return false
  }

  if (user.role === 'organization') {
    if (permission === 'view_only_added_units') {
      return false
    }
    if (
      permission === 'assign_leads_to_organization' ||
      permission === 'access_live_calls' ||
      permission === 'delete_lead_btn'
    ) {
      const actualPermissions = getEffectivePermissionsSync(user)
      return actualPermissions.includes(permission)
    }
    if (user.features && user.features.length > 0) {
      const requiredFeature = getRequiredFeatureForPermission(permission)
      if (requiredFeature && requiredFeature !== 'units') {
        return checkFeatureMatching(user.features as CRMFeature[], requiredFeature)
      }
    }
    return true
  }

  if (user.role === 'administrator') {
    if (user.features && user.features.length > 0) {
      const requiredFeature = getRequiredFeatureForPermission(permission)
      if (requiredFeature) {
        return checkFeatureMatching(user.features as CRMFeature[], requiredFeature)
      }
    }
    return true
  }

  const permissions = effectivePermissions ?? getEffectivePermissionsSync(user)

  return permissions.includes(permission)
}

export async function getUserPermissions(user: CrmUserProfile | null): Promise<OrganizationPermission[]> {
  if (!user) {
    return []
  }

  if (user.role === 'administrator' || user.role === 'organization') {
    return getAvailablePermissions()
  }

  const memberRole = asInternalMemberRole(user)
  if (!memberRole) {
    return validatePermissions((user.permissions ?? []).map(String))
  }

  const orgId = user.organization_id
  const orgPermissions = orgId ? await getOrganizationPermissions(orgId) : []
  const orgFeaturesRaw = orgId ? await SessionContextApi.getOrganizationFeatures(orgId) : []
  const orgFeatures = validateFeatures(
    (Array.isArray(orgFeaturesRaw) ? orgFeaturesRaw : []).map(String)
  )

  const resolved = resolveMemberEntitlements({
    role: memberRole,
    orgPermissions,
    orgFeatures,
    userPermissions: (user.permissions ?? null) as OrganizationPermission[] | null,
    userFeatures: (user.features ?? null) as CRMFeature[] | null,
  })

  return validatePermissions(resolved.permissions.map(String))
}

// Check if user can perform action
export function canPerformAction(user: CrmUserProfile | null, action: OrganizationPermission, orgPermissions?: OrganizationPermission[]): boolean {
  return hasPermissionSync(user, action, orgPermissions)
}

// Get available permissions for Organization
export function getAvailablePermissions(): OrganizationPermission[] {
  return [...CORE_PERMISSIONS, ...HRMS_PERMISSIONS, ...CRM_PERMISSIONS]
}

// Validate permissions array
export function validatePermissions(permissions: string[]): OrganizationPermission[] {
  const validPermissions: OrganizationPermission[] = []
  const availablePermissions = getAvailablePermissions()

  for (const permission of permissions) {
    if (availablePermissions.includes(permission as OrganizationPermission)) {
      validPermissions.push(permission as OrganizationPermission)
    }
  }

  return validPermissions
}

// Format role label for display
export function formatRoleLabel(role: CrmUserProfile['role'] | null): string {
  if (!role) return 'Unknown'

  switch (role) {
    case 'administrator':
      return 'Administrator'
    case 'organization':
      return 'Organization'
    case 'manager':
      return 'Manager'
    case 'agent':
      return 'Agent'
    case 'channel_partner':
      return 'Channel Partner'
    case 'independent_agent':
      return 'Independent Agent'
    case 'hr':
      return 'HR'
    case 'other':
      return 'Other'
    default:
      return 'Unknown'
  }
}
