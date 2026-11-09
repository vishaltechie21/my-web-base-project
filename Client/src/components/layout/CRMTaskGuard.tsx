import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { canUserViewOpenTasks, canUserViewClosedTasks, canUserViewTaskPerformance } from '@shared/utils/crmAccess'
import { useProfile } from '@shared/hooks/useProfile'
import { resolveDashboardRoute } from '@shared/utils/resolveHomeRoute'
import Loader from '@shared/components/Loader'

interface CRMTaskGuardProps {
  children: ReactNode
  type: 'open' | 'closed' | 'performance'
  redirectTo?: string
}

/**
 * A specialized route guard for Task-related routes.
 * It uses the centralized crmAccess utility to determine if the user
 * has permission to view specific task sections.
 */
export function CRMTaskGuard({
  children,
  type,
  redirectTo,
}: CRMTaskGuardProps) {
  const { data: profile } = useProfile()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading, user } = usePermissions()
  const { can } = useAuthorizationAccess()
  const resolvedRedirect =
    redirectTo ?? resolveDashboardRoute(profile ?? null, hasPermission, hasFeature, can)

  if (!user && (featuresLoading || permissionsLoading)) {
    return <Loader label="Verifying Task access..." embedded />
  }

  let hasAccess = false
  if (type === 'open') {
    hasAccess = canUserViewOpenTasks(user, hasPermission, hasFeature)
  } else if (type === 'closed') {
    hasAccess = canUserViewClosedTasks(user, hasPermission, hasFeature)
  } else if (type === 'performance') {
    hasAccess = canUserViewTaskPerformance(user, hasPermission, hasFeature)
  }

  if (!hasAccess) {
    return <Navigate to={resolvedRedirect} replace />
  }

  return <>{children}</>
}
