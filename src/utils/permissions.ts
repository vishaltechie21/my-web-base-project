import type { OrganizationPermission, CrmUserProfile } from '../types/user'

// Permission descriptions for UI
export const PERMISSION_DESCRIPTIONS: Record<OrganizationPermission, string> = {
  block_unblock_agents: 'Block or unblock agents in the organization',
  block_unblock_managers: 'Block or unblock Managers in the organization',
  assign_leads: 'Assign leads to Managers and Agents',
  view_analytics: 'View organization analytics and reports',
  export_data: 'Export data and reports',
  manage_managers: 'Manage Manager settings and profiles',
  manage_agents: 'Manage Agent settings and profiles',
  view_leads: 'View all leads in the organization'
}

// Check if user has specific permission
export function hasPermission(user: CrmUserProfile | null, permission: OrganizationPermission): boolean {
  if (!user) return false
  
  // Administrator has all permissions
  if (user.role === 'administrator') return true
  
  // Organization needs explicit permission
  if (user.role === 'organization') {
    return user.permissions?.includes(permission) ?? false
  }
  
  // Manager and Agent have no permissions
  return false
}

// Check if user can perform action
export function canPerformAction(user: CrmUserProfile | null, action: OrganizationPermission): boolean {
  return hasPermission(user, action)
}

// Get available permissions for Organization
export function getAvailablePermissions(): OrganizationPermission[] {
  return [
    'block_unblock_agents',
    'block_unblock_managers',
    'assign_leads',
    'view_analytics',
    'export_data',
    'manage_managers',
    'manage_agents',
    'view_leads'
  ]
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
    default:
      return 'Unknown'
  }
}
