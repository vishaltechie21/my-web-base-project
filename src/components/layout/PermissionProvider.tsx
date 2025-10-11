import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { useProfile } from '../../hooks/useProfile'
import type { CrmUserProfile, OrganizationPermission } from '../../types/user'
import { hasPermission } from '../../utils/permissions'

interface PermissionContextType {
  user: CrmUserProfile | null
  hasPermission: (permission: OrganizationPermission) => boolean
  canPerformAction : (action: OrganizationPermission) => boolean
  isLoading: boolean
}

const PermissionContext = createContext<PermissionContextType | undefined>(undefined)

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { data: user, loading } = useProfile()

  const checkPermission = (permission: OrganizationPermission): boolean => {
    return hasPermission(user, permission)
  }

  const checkAction = (action: OrganizationPermission): boolean => {
    return hasPermission(user, action)
  }

  return (
    <PermissionContext.Provider
      value={{
        user,
        hasPermission: checkPermission,
        canPerformAction: checkAction,
        isLoading: loading
      }}
    >
      {children}
    </PermissionContext.Provider>
  )
}

export function usePermissions() {
  const context = useContext(PermissionContext)
  if (context === undefined) {
    throw new Error('usePermissions must be used within a PermissionProvider')
  }
  return context
}
