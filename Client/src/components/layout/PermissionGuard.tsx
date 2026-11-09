import type { ReactNode } from 'react'
import { usePermissions } from '@core/auth/permissions-context'
import type { OrganizationPermission } from '@shared/types/user'
import Loader from '@shared/components/Loader'

interface PermissionGuardProps {
  permission: OrganizationPermission
  children: ReactNode
  fallback?: ReactNode
}

export function PermissionGuard({ permission, children, fallback }: PermissionGuardProps) {
  const { hasPermission, isLoading } = usePermissions()

  if (isLoading) {
    return <Loader label="Loading permissions..." fullScreen />
  }

  if (!hasPermission(permission)) {
    return fallback || (
      <div className="text-center py-8">
        <div className="text-error font-medium">Access Denied</div>
        <div className="text-sm text-theme-secondary mt-1">
          You don't have permission to access this feature
        </div>
      </div>
    )
  }

  return <>{children}</>
}

interface ActionButtonProps {
  permission: OrganizationPermission
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  className?: string
}

export function ActionButton({ permission, children, onClick, disabled, className }: ActionButtonProps) {
  const { hasPermission } = usePermissions()

  if (!hasPermission(permission)) {
    return null
  }

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {children}
    </button>
  )
}
