import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { OrganizationPermission } from '../../types/user'
import { hasPermissionSync, getUserPermissions } from '../../utils/permissions'
import { PermissionsContext } from './permissions-context'

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()
  const [permissions, setPermissions] = useState<OrganizationPermission[]>([])
  const [permissionsLoading, setPermissionsLoading] = useState(true)

  // Load permissions when user changes
  useEffect(() => {
    let mounted = true
    
    async function loadPermissions() {
      if (!user) {
        setPermissions([])
        setPermissionsLoading(false)
        return
      }
      
      setPermissionsLoading(true)
      try {
        const userPermissions = await getUserPermissions(user)
        if (mounted) {
          setPermissions(userPermissions)
        }
      } catch (error) {
        console.error('Error loading permissions:', error)
        if (mounted) {
          setPermissions([])
        }
      } finally {
        if (mounted) {
          setPermissionsLoading(false)
        }
      }
    }
    
    loadPermissions()
    
    return () => {
      mounted = false
    }
  }, [user])

  const checkPermission = (permission: OrganizationPermission): boolean => {
    return hasPermissionSync(user, permission, permissions)
  }

  return (
    <PermissionsContext.Provider
      value={{
        user,
        permissions,
        hasPermission: checkPermission,
        isLoading: loading || permissionsLoading
      }}
    >
      {children}
    </PermissionsContext.Provider>
  )
}
