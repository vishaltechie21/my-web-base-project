import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from './FeatureProvider'
import type { CRMFeature } from '../../types/user'

interface FeatureGuardProps {
  feature: CRMFeature
  children: ReactNode
  fallback?: ReactNode
  redirectTo?: string
}

export function FeatureGuard({ feature, children, fallback, redirectTo = '/dashboard' }: FeatureGuardProps) {
  const { hasFeature, isLoading } = useFeatures()

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading...</p>
        </div>
      </div>
    )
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
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-neutral-600">Loading...</p>
        </div>
      </div>
    )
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

