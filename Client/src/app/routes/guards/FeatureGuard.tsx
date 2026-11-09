import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useProfile } from '@shared/hooks/useProfile'
import { getRoleBasedRoute } from '@shared/utils/roleBasedRoutes'
import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import Loader from '@shared/components/Loader'

interface FeatureGuardProps {
  feature: CRMFeature
  children: ReactNode
  fallback?: ReactNode
  redirectTo?: string
  permissionBypass?: OrganizationPermission | OrganizationPermission[]
}

export function FeatureGuard({ feature, children, fallback, redirectTo, permissionBypass }: FeatureGuardProps) {
  const { data: profile } = useProfile()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()
  const resolvedRedirect = redirectTo ?? getRoleBasedRoute('/dashboard', profile?.role)

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Loading access..." fullScreen />
  }

  const hasDirectPermission = permissionBypass
    ? Array.isArray(permissionBypass)
      ? permissionBypass.some(p => hasPermission(p))
      : hasPermission(permissionBypass)
    : false

  if (!hasFeature(feature) && !hasDirectPermission) {
    if (feature === 'units' && profile?.role === 'organization') {
      // Bypass units feature check for org role
    } else {
      if (fallback) {
        return <>{fallback}</>
      }
      return <Navigate to={resolvedRedirect} replace />
    }
  }

  return <>{children}</>
}

interface MultiFeatureGuardProps {
  features: CRMFeature[]
  requireAll?: boolean // If true, requires all features. If false, requires at least one
  children: ReactNode
  fallback?: ReactNode
  redirectTo?: string
}

export function MultiFeatureGuard({
  features,
  requireAll = false,
  children,
  fallback,
  redirectTo
}: MultiFeatureGuardProps) {
  const { data: profile } = useProfile()
  const { hasFeature, isLoading } = useFeatures()
  const resolvedRedirect = redirectTo ?? getRoleBasedRoute('/dashboard', profile?.role)

  if (isLoading) {
    return <Loader label="Loading features..." fullScreen />
  }

  const hasAccess = requireAll
    ? features.every(f => hasFeature(f))
    : features.some(f => hasFeature(f))

  if (!hasAccess) {
    if (fallback) {
      return <>{fallback}</>
    }
    return <Navigate to={resolvedRedirect} replace />
  }

  return <>{children}</>
}
