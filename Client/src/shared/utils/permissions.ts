import type { OrganizationPermission, CrmUserProfile, CRMFeature } from '@shared/types/user'
import { SessionContextApi } from '@core/auth/sessionContextService'
import { resolveMemberEntitlements } from './roleEntitlementDefaults'
import { getCachedOrganizationFeatures, validateFeatures, checkFeatureMatching } from './features'
import {
  PERMISSION_TO_FEATURE_MAP,
  getRequiredFeatureForPermission,
  isPermissionAvailableForFeatures,
  stripPermissionsForFeatures,
  getPermissionsForFeature,
} from './permissionFeatureMap'

export {
  PERMISSION_TO_FEATURE_MAP,
  getRequiredFeatureForPermission,
  isPermissionAvailableForFeatures,
  stripPermissionsForFeatures,
  getPermissionsForFeature,
}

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
  view_hrms_assets: 'View HRMS assets dashboard, register, and assignment history',
  manage_hrms_assets: 'Create, edit, import, and print barcode labels for HRMS assets',
  assign_hrms_assets: 'Assign, transfer, and record returns of employee assets',
  approve_hrms_asset_requests: 'Approve or reject employee asset requests and replacements',
  manage_hrms_asset_maintenance: 'Log asset repairs, maintenance costs, warranties, and write-offs',
  manage_hrms_asset_audits: 'Run physical asset audits and reconcile missing or damaged items',
  manage_hrms_asset_recovery: 'Assess damage or loss charges and manage recovery/waiver status',
  view_hrms_asset_reports: 'View and export asset, warranty, recovery, and depreciation reports',
  configure_hrms_assets: 'Manage asset categories, locations, kits, and acknowledgement policy',
  delete_hrms_assets: 'Retire, dispose, or delete asset records',
  configure_payroll: 'Configure salary components, salary structures, and payroll settings',
  manage_payroll_management: 'Enable Payroll Management dashboard access',
  view_payroll: 'View payroll records and payroll summaries',
  generate_payroll: 'Generate payroll for selected month and employees',
  approve_payroll_admin: 'Approve salary assignments and payroll runs at admin level',
  approve_payroll_org: 'Approve salary assignments and payroll runs at organization level',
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

  // Hospital Management (HMS)
  module_access_hospital: 'Allow access to the Hospital Management module',
  access_hospital_dashboard: 'View the hospital dashboard and its statistics',
  access_hospital_patients: 'View the patient register and patient profiles',
  manage_hospital_patients: 'Register new patients and edit patient records',
  delete_hospital_patients: 'Deactivate patient records',
  export_hospital_patients: 'Export the patient register',
  access_hospital_medical_history:
    'View a patient full medical history (appointments, prescriptions, lab results, invoices)',
  access_hospital_appointments: 'View appointments and the daily queue',
  manage_hospital_appointments: 'Book, reschedule and edit appointments',
  cancel_hospital_appointments: 'Cancel appointments and mark patients as no-show',
  export_hospital_appointments: 'Export appointment lists',
  access_hospital_doctors: 'View doctor profiles and schedules',
  manage_hospital_doctors: 'Register doctors and edit their clinical profiles',
  manage_hospital_doctor_schedule: 'Set doctor availability, consulting hours and leave',
  manage_hospital_staff: 'Create hospital staff and doctor logins, change their role and reset passwords',
  access_hospital_departments: 'View hospital departments',
  manage_hospital_departments: 'Create and edit hospital departments',
  access_hospital_ipd: 'View wards, beds and bed occupancy',
  manage_hospital_ipd: 'Create and edit wards and beds',
  admit_hospital_patients: 'Admit patients and transfer them between beds',
  discharge_hospital_patients: 'Discharge in-patients',
  access_hospital_prescriptions: 'View prescriptions',
  manage_hospital_prescriptions: 'Write and edit prescriptions',
  access_hospital_lab: 'View laboratory orders and results',
  manage_hospital_lab: 'Create and update laboratory orders',
  enter_hospital_lab_results: 'Enter and amend laboratory test results',
  manage_hospital_lab_catalog: 'Manage the laboratory test catalogue and pricing',
  approve_hospital_lab_reports: 'Approve, sign and reopen laboratory reports',
  access_hospital_pharmacy: 'View pharmacy stock, batches and movements',
  manage_hospital_pharmacy: 'Manage inventory items and receive stock batches',
  dispense_hospital_pharmacy: 'Dispense medicines against prescriptions',
  adjust_hospital_stock: 'Make manual stock adjustments and write-offs',
  access_hospital_billing: 'View invoices, payments and outstanding balances',
  manage_hospital_billing: 'Create and edit invoices',
  cancel_hospital_invoice: 'Cancel invoices',
  collect_hospital_payment: 'Record payments against invoices',
  refund_hospital_payment: 'Issue refunds against invoices',
  export_hospital_billing: 'Export billing and revenue reports',

  // Factory
  access_factory: 'See factory stock and papers, without rates and values',
  manage_factory_store: 'Buy, receive, issue and count material, send and receive job work, and see its rates',
  manage_factory_production: 'Enter the work done at each stage, without rates',
  manage_factory_orders: 'Manage products, customer orders, work orders and workers, and see their rates',
  manage_factory_dispatch: 'Send goods, take returns, and make bills and credit notes',
  manage_factory_wages: 'See what each worker earned, and close and pay wages',
  manage_factory: 'Change factory settings, stores and stages, add staff logins, and cancel papers',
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

/** Everything the hospital feature unlocks, taken from the feature map. */
export const HOSPITAL_PERMISSIONS: OrganizationPermission[] = getPermissionsForFeature('hospital')

/** Everything the factory feature unlocks. */
export const FACTORY_PERMISSIONS: OrganizationPermission[] = getPermissionsForFeature('factory')

export const CORE_PERMISSIONS: OrganizationPermission[] = [
  'add_managers',
  'add_agents',
  'delete_managers',
  'delete_agents',
  'transfer_agents',
]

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
  'view_hrms_assets',
  'manage_hrms_assets',
  'assign_hrms_assets',
  'approve_hrms_asset_requests',
  'manage_hrms_asset_maintenance',
  'manage_hrms_asset_audits',
  'manage_hrms_asset_recovery',
  'view_hrms_asset_reports',
  'configure_hrms_assets',
  'delete_hrms_assets',
  'configure_payroll',
  'manage_payroll_management',
  'view_payroll',
  'generate_payroll',
  'approve_payroll_admin',
  'approve_payroll_org',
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

/**
 * These hide units instead of giving access, so an administrator never has them.
 * Mirrors ADMINISTRATOR_EXCLUDED in Server/src/authorization/LegacyPermissionEvaluator.ts.
 */
const ADMINISTRATOR_EXCLUDED: OrganizationPermission[] = [
  'view_only_added_units',
  'view_own_held_units',
  'view_own_strong_held_units',
  'view_own_booked_units',
]

/** An administrator runs the platform: everything is allowed, for every organization. */
export function administratorHasPermission(permission: OrganizationPermission): boolean {
  return !ADMINISTRATOR_EXCLUDED.includes(permission)
}

/** Switched off by the administrator for the signed-in user's whole organization. */
let blockedPermissions: readonly string[] | null = null

/** Called with every answer about access from the server. Null: no administrator set the access yet. */
export function setBlockedPermissions(permissions: readonly string[] | null): void {
  blockedPermissions = permissions
}

/** An owner may do everything in the modules it has, except what this is true for. */
export function isSwitchedOff(permission: OrganizationPermission): boolean {
  return blockedPermissions?.includes(permission) ?? false
}

/**
 * Until an administrator sets the access of an organization, its owner also
 * opens a few modules that were never given: units, integrations and payroll.
 */
export function ownerOpensModule(feature: CRMFeature, hasFeature: (feature: CRMFeature) => boolean): boolean {
  return blockedPermissions === null || hasFeature(feature)
}

export async function hasPermission(
  user: CrmUserProfile | null,
  permission: OrganizationPermission
): Promise<boolean> {
  if (!user) {
    return false
  }

  if (user.role === 'administrator') {
    return administratorHasPermission(permission)
  }

  if (isSwitchedOff(permission)) {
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

  if (user.role === 'administrator') {
    return administratorHasPermission(permission)
  }

  if (isSwitchedOff(permission)) {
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
      if (requiredFeature && (requiredFeature !== 'units' || blockedPermissions)) {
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

  if (user.role === 'administrator') {
    return getAvailablePermissions().filter(administratorHasPermission)
  }

  if (user.role === 'organization') {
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
  return [...CORE_PERMISSIONS, ...HRMS_PERMISSIONS, ...CRM_PERMISSIONS, ...HOSPITAL_PERMISSIONS, ...FACTORY_PERMISSIONS]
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
