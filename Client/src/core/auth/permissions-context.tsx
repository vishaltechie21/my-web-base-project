import { createContext, useContext } from 'react'
import type { OrganizationPermission, CrmUserProfile } from '@shared/types/user'

export type PermissionsContextValue = {
  user: CrmUserProfile | null
  permissions: OrganizationPermission[]
  hasPermission: (permission: OrganizationPermission) => boolean
  isLoading: boolean
  refreshPermissions: () => Promise<void>
}

export const PermissionsContext = createContext<PermissionsContextValue | undefined>(undefined)

export function usePermissions(): PermissionsContextValue {
  const ctx = useContext(PermissionsContext)
  if (!ctx) throw new Error('usePermissions must be used within PermissionProvider')
  return ctx
}
