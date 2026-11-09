import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { canUserViewLeads, canUserViewLeadProfile } from '@shared/utils/crmAccess'
import { useProfile } from '@shared/hooks/useProfile'
import { resolveDashboardRoute } from '@shared/utils/resolveHomeRoute'
import Loader from '@shared/components/Loader'

interface CRMLeadGuardProps {
  children: ReactNode
  requireProfile?: boolean
  redirectTo?: string
}

/**
 * A specialized route guard for Leads-related routes.
 * It uses the centralized crmAccess utility to determine if the user
 * has permission to view the leads table or specific lead profiles.
 */
export function CRMLeadGuard({
  children,
  requireProfile = false,
  redirectTo,
}: CRMLeadGuardProps) {
  const { data: profile } = useProfile()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading, user } = usePermissions()
  const { can } = useAuthorizationAccess()
  const resolvedRedirect =
    redirectTo ?? resolveDashboardRoute(profile ?? null, hasPermission, hasFeature, can)

  if (!user && (featuresLoading || permissionsLoading)) {
    return <Loader label="Verifying CRM access..." embedded />
  }

  const hasAccess = requireProfile
    ? canUserViewLeadProfile(user, hasPermission, hasFeature)
    : canUserViewLeads(user, hasPermission, hasFeature)

  if (!hasAccess) {
    return <Navigate to={resolvedRedirect} replace />
  }

  return <>{children}</>
}
