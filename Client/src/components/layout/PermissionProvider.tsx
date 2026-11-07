import { useEffect, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { OrganizationPermission } from '../../types/user'
import {
  hasPermissionSync,
  getUserPermissions,
  getEffectivePermissionsSync,
  validatePermissions,
} from '../../utils/permissions'
import { PermissionsContext } from './permissions-context'
import { useAuthorization } from './authorization-context'
import { isEnforcedAuthMode } from '../../services/authorizationService'
import { supabase } from '../../lib/supabase'

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const { bundle, isLoading: authLoading } = useAuthorization()
  const [permissions, setPermissions] = useState<OrganizationPermission[]>(() => {
    return user ? getEffectivePermissionsSync(user) : []
  })
  const [permissionsLoading, setPermissionsLoading] = useState(() => !user)

  const useServerBundle = bundle !== null && isEnforcedAuthMode(bundle.auth_mode)

  const loadPermissions = useCallback(async () => {
    if (!user) {
      setPermissions([])
      setPermissionsLoading(false)
      return
    }

    if (useServerBundle && bundle) {
      setPermissions(bundle.legacy_permissions)
      setPermissionsLoading(false)
      return
    }

    if (permissions.length === 0) {
      setPermissionsLoading(true)
    }
    try {
      const userPermissions = await getUserPermissions(user)
      setPermissions(userPermissions)
    } catch (error) {
      console.error('Error loading permissions:', error)
      setPermissions(getEffectivePermissionsSync(user))
    } finally {
      setPermissionsLoading(false)
    }
  }, [user, useServerBundle, bundle, permissions.length])

  useEffect(() => {
    void loadPermissions()
  }, [loadPermissions])

  useEffect(() => {
    if (!user || useServerBundle) {
      return
    }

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
          void loadPermissions()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user, useServerBundle, loadPermissions])

  const checkPermission = (permission: OrganizationPermission): boolean => {
    if (useServerBundle && bundle) {
      if (bundle.legacy_permissions.includes(permission)) {
        return true
      }
      // Profile may include newly granted keys before the auth bundle catalog includes them.
      if (user?.permissions?.includes(permission)) {
        const profilePerms = validatePermissions((user.permissions ?? []).map(String))
        return hasPermissionSync(user, permission, profilePerms)
      }
      return false
    }
    return hasPermissionSync(user, permission, permissions)
  }

  return (
    <PermissionsContext.Provider
      value={{
        user,
        permissions,
        hasPermission: checkPermission,
        isLoading: loading || authLoading || permissionsLoading,
        refreshPermissions: loadPermissions
      }}
    >
      {children}
    </PermissionsContext.Provider>
  )
}
