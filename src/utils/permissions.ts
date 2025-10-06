import type { SuperAdminPermission, CrmUserProfile } from '../types/user'

// Permission descriptions for UI
export const PERMISSION_DESCRIPTIONS: Record<SuperAdminPermission, string> = {
  block_unblock_users: 'Block or unblock users in the organization',
  block_unblock_sub_admins: 'Block or unblock Sub Admins in the organization',
  assign_leads: 'Assign leads to Sub Admins and Users',
  view_analytics: 'View organization analytics and reports',
  export_data: 'Export data and reports',
  manage_sub_admins: 'Manage Sub Admin settings and profiles',
  manage_users: 'Manage User settings and profiles',
  view_leads: 'View all leads in the organization'
}

// Check if user has specific permission
export function hasPermission(user: CrmUserProfile | null, permission: SuperAdminPermission): boolean {
  if (!user) return false
  
  // Administrator has all permissions
  if (user.role === 'administrator') return true
  
  // Super Admin needs explicit permission
  if (user.role === 'super_admin') {
    return user.permissions?.includes(permission) ?? false
  }
  
  // Sub Admin and User have no permissions
  return false
}

// Check if user can perform action
export function canPerformAction(user: CrmUserProfile | null, action: SuperAdminPermission): boolean {
  return hasPermission(user, action)
}

// Get available permissions for Super Admin
export function getAvailablePermissions(): SuperAdminPermission[] {
  return [
    'block_unblock_users',
    'block_unblock_sub_admins',
    'assign_leads',
    'view_analytics',
    'export_data',
    'manage_sub_admins',
    'manage_users',
    'view_leads'
  ]
}

// Validate permissions array
export function validatePermissions(permissions: string[]): SuperAdminPermission[] {
  const validPermissions: SuperAdminPermission[] = []
  const availablePermissions = getAvailablePermissions()
  
  for (const permission of permissions) {
    if (availablePermissions.includes(permission as SuperAdminPermission)) {
      validPermissions.push(permission as SuperAdminPermission)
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
    case 'super_admin':
      return 'Super Admin'
    case 'sub_admin':
      return 'Sub Admin'
    case 'user':
      return 'User'
    default:
      return 'Unknown'
  }
}
