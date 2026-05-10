import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import type { CRMFeature, OrganizationPermission } from '../../types/user'
import Loader from '../Loader'

interface FeatureGuardProps {
  feature: CRMFeature
  children: ReactNode
  fallback?: ReactNode
  redirectTo?: string
  permissionBypass?: OrganizationPermission | OrganizationPermission[]
}

export function FeatureGuard({ feature, children, fallback, redirectTo = '/dashboard', permissionBypass }: FeatureGuardProps) {
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Loading access..." fullScreen />
  }

  const hasDirectPermission = permissionBypass
    ? Array.isArray(permissionBypass)
      ? permissionBypass.some(p => hasPermission(p))
      : hasPermission(permissionBypass)
    : false

  if (!hasFeature(feature) && !hasDirectPermission) {
    if (fallback) {
      return <>{fallback}</>
    }
    return <Navigate to={redirectTo} replace />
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
  redirectTo = '/dashboard'
}: MultiFeatureGuardProps) {
  const { hasFeature, isLoading } = useFeatures()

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
    return <Navigate to={redirectTo} replace />
  }

  return <>{children}</>
}
