import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '../../hooks/useFeatures'
import type { CRMFeature } from '../../types/user'
import Loader from '../Loader'

interface FeatureGuardProps {
  feature: CRMFeature
  children: ReactNode
  fallback?: ReactNode
  redirectTo?: string
}

export function FeatureGuard({ feature, children, fallback, redirectTo = '/dashboard' }: FeatureGuardProps) {
  const { hasFeature, isLoading } = useFeatures()

  if (isLoading) {
    return <Loader label="Loading features..." fullScreen />
  }

  if (!hasFeature(feature)) {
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
