import { useEffect, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import Loader from '@shared/components/Loader'
import { useProfile } from '@shared/hooks/useProfile'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { isLimitedToHospital, resolveHomeRoute } from '@shared/utils/resolveHomeRoute'

/**
 * Wraps every page outside the Hospital module, and sends logins that have
 * only that module back to it.
 */
export function HospitalOnlyGate({ children }: { children: ReactNode }) {
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { can, isLoading: authorizationLoading } = useAuthorizationAccess()
  const loading = profileLoading || permissionsLoading || featuresLoading || authorizationLoading

  // Waits for the first answer only, so a later refresh never clears a page.
  const [settled, setSettled] = useState(!loading)
  useEffect(() => {
    if (!loading) setSettled(true)
  }, [loading])

  if (!settled) return <Loader label="Checking access..." embedded />
  if (isLimitedToHospital(profile ?? null, hasPermission, hasFeature, can)) {
    return <Navigate to={resolveHomeRoute(profile ?? null, hasPermission, hasFeature, can)} replace />
  }
  return <>{children}</>
}
