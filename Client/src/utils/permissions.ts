import type { OrganizationPermission, CrmUserProfile, CRMFeature } from '../types/user'
import { SessionContextApi } from '../services/sessionContextService'

// Re-export OrganizationPermission for use in other modules
export type { OrganizationPermission }

// Permission descriptions for UI
export const PERMISSION_DESCRIPTIONS: Record<OrganizationPermission, string> = {
  transfer_agents: 'Transfer agents to a different manager',
  delete_managers: 'Delete managers from the organization',
  delete_agents: 'Delete agents from the organization',
  add_managers: 'Add managers to the organization',
  add_agents: 'Add agents to the organization',
  create_employees: 'Create new employee profiles',
  view_employees: 'View employee information',
  edit_employees: 'Edit employee information',
  delete_employees: 'Delete employees from the organization',
  manage_attendance: 'Manage and mark employee attendance (including manual entries)',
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
  manage_unit_timeline: 'Allow editing and deleting events in the Unit Timeline',
  edit_unit_btn: 'Allow updating unit details',
  can_export_units: 'Allow exporting unit details to Excel',
  only_view_available_units: 'Only allow to view available units',
  module_access_leads: 'Allow access to Leads module',
  module_access_deals: 'Allow access to Deal Management module',
  module_access_calls: 'Allow access to Call Management module',
  module_access_tasks: 'Allow access to Task Management module',
  module_access_inventory: 'Allow access to Inventory module',
  module_access_team: 'Allow access to Team Management module',
  module_access_hrms: 'Allow access to HRMS module',
  can_see_overdue_price: 'Allow viewing Overdue Price Units page'
}

export const CRM_PERMISSIONS: OrganizationPermission[] = [
  'access_leads',
  'access_leads_readonly',
  'access_lead_profile',
  'access_open_tasks',
  'access_closed_tasks',
  'access_task_performance',
  'access_call_history',
  'access_caller_desk',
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
  'manage_unit_timeline',
  'edit_unit_btn',
  'can_export_units',
  'only_view_available_units',
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
  'module_access_hrms',
  'can_see_overdue_price'
]

export const CORE_PERMISSIONS: OrganizationPermission[] = [
  'add_managers',
  'add_agents',
  'delete_managers',
  'delete_agents'
]

export const HRMS_PERMISSIONS: OrganizationPermission[] = [
  'create_employees',
  'view_employees',
  'edit_employees',
  'delete_employees',
  'manage_attendance',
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
  'view_previous_month_attendance'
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

// Check if user has specific permission (async version)
export async function hasPermission(user: CrmUserProfile | null, permission: OrganizationPermission): Promise<boolean> {
  if (!user) return false

  // Administrator is read-only
  if (user.role === 'administrator') return false

  // Organization and HR check their own permissions
  if (user.role === 'organization' || user.role === 'hr') {
    return user.permissions?.includes(permission) ?? false
  }

  // Managers and Agents inherit permissions from their organization
  if (user.role === 'manager' || user.role === 'agent') {
    const orgPermissions = await getOrganizationPermissions(user.organization_id)
    const hasPerm = orgPermissions.includes(permission)

    if (!hasPerm && user.role === 'manager' && permission.startsWith('module_access_')) {
      const hasAnyModulePerm = orgPermissions.some(p => p.startsWith('module_access_')) || 
                               (user.permissions || []).some(p => p.startsWith('module_access_'));
      if (!hasAnyModulePerm) return true;
    }

    return hasPerm
  }

  return false
}

// Check if user has specific permission (synchronous version)
// Note: For managers/agents, this only works if permissions are pre-loaded
// export function hasPermissionSync(user: CrmUserProfile | null, permission: OrganizationPermission, orgPermissions?: OrganizationPermission[]): boolean {
//   if (!user) return false

//   // Administrator is read-only
//   if (user.role === 'administrator') return false

//   // Organization and HR check their own permissions
//   if (user.role === 'organization' || user.role === 'hr') {
//     return user.permissions?.includes(permission) ?? false
//   }

//   // For managers/agents, use provided org permissions or check cache
//   if (user.role === 'manager' || user.role === 'agent') {
//     if (orgPermissions) {
//       return orgPermissions.includes(permission)
//     }

//     // Check cache
//     if (user.organization_id) {
//       const cached = organizationPermissionsCache.get(user.organization_id)
//       if (cached) {
//         return cached.permissions.includes(permission)
//       }
//     }

//     return false
//   }

//   return false
// }

export function hasPermissionSync(
  user: CrmUserProfile | null,
  permission: OrganizationPermission,
  orgPermissions?: OrganizationPermission[]
): boolean {
  if (!user) return false

  // ✅ Administrator and Organization have full access unless restricted by features
  if (user.role === 'administrator' || user.role === 'organization') {
    // If user has restricted features, we must check if the permission requires a feature
    if (user.features && user.features.length > 0) {
      const permissionToFeatureMap: Partial<Record<OrganizationPermission, string>> = {
        'access_leads': 'leads',
        'access_leads_readonly': 'leads',
        'access_lead_profile': 'leads',
        'export_leads': 'leads',
        'access_deals': 'deals',
        'access_won_deals': 'deals',
        'access_lost_deals': 'deals',
        'access_reopen_requests': 'deals',
        'export_deals': 'deals',
        'access_open_tasks': 'tasks',
        'access_closed_tasks': 'tasks',
        'access_task_performance': 'tasks',
        'create_task': 'tasks',
        'export_tasks': 'tasks',
        'access_call_history': 'calling',
        'access_caller_desk': 'calling',
        'export_calls': 'calling',
        'manage_assignment_rules': 'assignment_rules',
        'manage_attendance': 'hrms',
        'approve_leaves': 'hrms',
        'manage_performance': 'hrms',
        'manage_documents': 'hrms',
        'manage_onboarding': 'hrms',
        'manage_offboarding': 'hrms',
        'configure_payroll': 'hrms',
        'manage_payroll_management': 'hrms',
        'view_payroll': 'hrms',
        'generate_payroll': 'hrms',
        'approve_payroll_admin': 'hrms',
        'approve_payroll_org': 'hrms',
        'configure_biometric': 'hrms',
        'manage_hr_tasks': 'hrms',
        'manage_departments': 'hrms',
        'manage_unit_timeline': 'units',
        'edit_unit_btn': 'units',
        'only_view_available_units': 'units',
        'module_access_leads': 'leads',
        'module_access_deals': 'deals',
        'module_access_calls': 'calling',
        'module_access_tasks': 'tasks',
        'module_access_inventory': 'units',
        'module_access_team': 'leads'
      };

      const requiredFeature = permissionToFeatureMap[permission];
      if (requiredFeature) {
        return user.features.includes(requiredFeature as CRMFeature);
      }
    }
    return true;
  }

  let hasPerm = false;
  let hasAnyModulePerm = false;

  // ✅ Use the provided list if available (this is the most fresh data from context)
  if (orgPermissions) {
    hasPerm = orgPermissions.includes(permission)
    hasAnyModulePerm = orgPermissions.some(p => p.startsWith('module_access_'))
  }
  // ✅ Fallback to user's own permissions (for Organization, HR, and custom overrides)
  else if (user.permissions?.includes(permission)) {
    hasPerm = true
  } 
  // ✅ Fallback to cache for manager/agent if orgPermissions not provided
  else if (['manager', 'agent'].includes(user.role) && user.organization_id) {
    const cached = organizationPermissionsCache.get(user.organization_id)
    if (cached) {
      hasPerm = cached.permissions.includes(permission)
      hasAnyModulePerm = cached.permissions.some(p => p.startsWith('module_access_'))
    }
  }

  if (!hasAnyModulePerm && user.permissions) {
    hasAnyModulePerm = user.permissions.some(p => p.startsWith('module_access_'))
  }

  if (!hasPerm && user.role === 'manager' && permission.startsWith('module_access_')) {
    if (!hasAnyModulePerm) return true;
  }

  return hasPerm
}

// Get all permissions for a user
export async function getUserPermissions(user: CrmUserProfile | null): Promise<OrganizationPermission[]> {
  if (!user) return []

  // Administrator and Organization get full permissions (usually filtered by features in UI)
  if (user.role === 'administrator' || user.role === 'organization') {
    return getAvailablePermissions()
  }

  // HR get permissions from their own record
  if (user.role === 'hr') {
    return user.permissions || []
  }

  // Managers, Agents, and Other roles check their own permissions first (user-specific overrides)
  // then fallback to organization permissions
  const userSpecificPermissions = user.permissions || []
  
  if (['manager', 'agent'].includes(user.role)) {
    const orgPermissions = await getOrganizationPermissions(user.organization_id)
    // Merge user permissions with org permissions
    const merged = Array.from(new Set([...userSpecificPermissions, ...orgPermissions]))

    if (user.role === 'manager') {
      const hasAnyModulePerm = merged.some(p => p.startsWith('module_access_'));
      if (!hasAnyModulePerm) {
        const modulePerms: OrganizationPermission[] = [
          'module_access_leads', 'module_access_deals', 'module_access_calls', 
          'module_access_tasks', 'module_access_inventory', 'module_access_team'
        ];
        return Array.from(new Set([...merged, ...modulePerms]));
      }
    }

    return merged
  }

  // Other role: ONLY use their own permissions (no organization inheritance)
  if (user.role === 'other') {
    return userSpecificPermissions
  }

  return userSpecificPermissions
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
