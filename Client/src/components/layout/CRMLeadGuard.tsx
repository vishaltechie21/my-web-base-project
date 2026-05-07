import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import { canUserViewLeads, canUserViewLeadProfile } from '../../utils/crmAccess'
import Loader from '../Loader'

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
  redirectTo = '/dashboard' 
}: CRMLeadGuardProps) {
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading, user } = usePermissions()

  if (featuresLoading || permissionsLoading) {
    return <Loader label="Verifying CRM access..." fullScreen />
  }

  // Use the centralized utility to check access
  const hasAccess = requireProfile
    ? canUserViewLeadProfile(user, hasPermission, hasFeature)
    : canUserViewLeads(user, hasPermission, hasFeature);

  if (!hasAccess) {
    return <Navigate to={redirectTo} replace />
  }

  return <>{children}</>
}
