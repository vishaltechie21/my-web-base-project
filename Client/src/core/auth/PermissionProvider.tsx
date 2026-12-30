import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import type { OrganizationPermission } from '@shared/types/user'
import {
  administratorHasPermission,
  hasPermissionSync,
  getUserPermissions,
  getEffectivePermissionsSync,
  validatePermissions,
} from '@shared/utils/permissions'
import { PermissionsContext } from './permissions-context'
import { useAuthorization } from './authorization-context'
import { isEnforcedAuthMode } from './authorizationService'
import { supabase } from '@core/supabase/client'

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const { bundle, isLoading: authLoading } = useAuthorization()
  const [permissions, setPermissions] = useState<OrganizationPermission[]>(() => {
    return user ? getEffectivePermissionsSync(user) : []
  })
  const [permissionsLoading, setPermissionsLoading] = useState(() => !user)

  const hasLoaded = useRef(permissions.length > 0)

  const useServerBundle = bundle !== null && isEnforcedAuthMode(bundle.auth_mode)

  const loadPermissions = useCallback(async () => {
    if (!user) {
      hasLoaded.current = false
      setPermissions([])
      setPermissionsLoading(false)
      return
    }

    if (useServerBundle && bundle) {
      setPermissions(bundle.legacy_permissions)
      setPermissionsLoading(false)
      return
    }

    if (!hasLoaded.current) {
      setPermissionsLoading(true)
    }
    try {
      const userPermissions = await getUserPermissions(user)
      setPermissions(userPermissions)
      hasLoaded.current = true
    } catch (error) {
      console.error('Error loading permissions:', error)
      setPermissions(getEffectivePermissionsSync(user))
    } finally {
      setPermissionsLoading(false)
    }
  }, [user, useServerBundle, bundle])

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

  const checkPermission = useCallback((permission: OrganizationPermission): boolean => {
    if (user?.role === 'administrator') return administratorHasPermission(permission)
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
  }, [user, permissions, useServerBundle, bundle])

  const isLoading = loading || authLoading || permissionsLoading
  const value = useMemo(
    () => ({
      user,
      permissions,
      hasPermission: checkPermission,
      isLoading,
      refreshPermissions: loadPermissions,
    }),
    [user, permissions, checkPermission, isLoading, loadPermissions]
  )

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  )
}
