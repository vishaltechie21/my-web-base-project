import { useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { OrganizationPermission } from '../../types/user'
import { hasPermissionSync, getUserPermissions } from '../../utils/permissions'
import { PermissionsContext } from './permissions-context'
import { mapToCrmUserProfile } from '../../types/user'
import { supabase } from '../../lib/supabase'
import { UserService } from '../../services/userService'

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const [permissions, setPermissions] = useState<OrganizationPermission[]>([])
  const [permissionsLoading, setPermissionsLoading] = useState(true)

  const loadPermissions = useCallback(async () => {
    if (!user) {
      setPermissions([])
      setPermissionsLoading(false)
      return
    }

    setPermissionsLoading(true)
    try {
      // Fetch fresh user data to get latest permissions
      const rawUser = await UserService.getUserById(user.id);
      const freshProfile = rawUser ? mapToCrmUserProfile(rawUser) : null;
      
      if (freshProfile) {
        const userPermissions = await getUserPermissions(freshProfile)
        setPermissions(userPermissions)
      } else {
        setPermissions(user.permissions || [])
      }
    } catch (error) {
      console.error('Error loading permissions:', error)
      setPermissions(user.permissions || [])
    } finally {
      setPermissionsLoading(false)
    }
  }, [user])

  // Load permissions when user changes
  useEffect(() => {
    loadPermissions()

    if (!user) return

    // Set up real-time subscription for the current user
    const channel = supabase
      .channel(`user-permissions-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${user.id}`,
        },
        () => {
          // Re-fetch permissions when the user record changes (e.g., permissions column updated)
          loadPermissions()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user, loadPermissions])

  const checkPermission = (permission: OrganizationPermission): boolean => {
    return hasPermissionSync(user, permission, permissions)
  }

  return (
    <PermissionsContext.Provider
      value={{
        user,
        permissions,
        hasPermission: checkPermission,
        isLoading: loading || permissionsLoading,
        refreshPermissions: loadPermissions
      }}
    >
      {children}
    </PermissionsContext.Provider>
  )
}
