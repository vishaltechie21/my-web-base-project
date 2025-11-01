import type { OrganizationPermission, CrmUserProfile } from '../types/user'
import { supabase } from '../../supabase/lib/supabase'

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
    const { data, error } = await supabase
      .from('users')
      .select('permissions')
      .eq('id', organizationId)
      .eq('role', 'organization')
      .single()
    
    if (error || !data) {
      console.warn('Could not fetch organization permissions:', error)
      return []
    }
    
    const permissions = (data.permissions as OrganizationPermission[]) || []
    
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
  
  // Administrator has all permissions
  if (user.role === 'administrator') return true
  
  // Organization checks their own permissions
  if (user.role === 'organization') {
    return user.permissions?.includes(permission) ?? false
  }
  
  // Managers and Agents inherit permissions from their organization
  if (user.role === 'manager' || user.role === 'agent') {
    const orgPermissions = await getOrganizationPermissions(user.organization_id)
    return orgPermissions.includes(permission)
  }
  
  return false
}

// Check if user has specific permission (synchronous version)
// Note: For managers/agents, this only works if permissions are pre-loaded
export function hasPermissionSync(user: CrmUserProfile | null, permission: OrganizationPermission, orgPermissions?: OrganizationPermission[]): boolean {
  if (!user) return false
  
  // Administrator has all permissions
  if (user.role === 'administrator') return true
  
  // Organization checks their own permissions
  if (user.role === 'organization') {
    return user.permissions?.includes(permission) ?? false
  }
  
  // For managers/agents, use provided org permissions or check cache
  if (user.role === 'manager' || user.role === 'agent') {
    if (orgPermissions) {
      return orgPermissions.includes(permission)
    }
    
    // Check cache
    if (user.organization_id) {
      const cached = organizationPermissionsCache.get(user.organization_id)
      if (cached) {
        return cached.permissions.includes(permission)
      }
    }
    
    return false
  }
  
  return false
}

// Get all permissions for a user
export async function getUserPermissions(user: CrmUserProfile | null): Promise<OrganizationPermission[]> {
  if (!user) return []
  
  // Administrator has all permissions
  if (user.role === 'administrator') {
    return getAvailablePermissions()
  }
  
  // Organization gets permissions from their own record
  if (user.role === 'organization') {
    return user.permissions || []
  }
  
  // Managers and Agents inherit permissions from their organization
  if (user.role === 'manager' || user.role === 'agent') {
    return await getOrganizationPermissions(user.organization_id)
  }
  
  return []
}

// Check if user can perform action
export function canPerformAction(user: CrmUserProfile | null, action: OrganizationPermission, orgPermissions?: OrganizationPermission[]): boolean {
  return hasPermissionSync(user, action, orgPermissions)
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
