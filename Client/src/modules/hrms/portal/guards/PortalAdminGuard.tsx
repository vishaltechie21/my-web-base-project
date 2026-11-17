import React from 'react'
import { Navigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import Loader from '@shared/components/Loader'

export function PortalAdminGuard({ children }: { children: React.ReactNode }) {
  const { data: profile, loading } = useProfile()

  if (loading) {
    return <Loader label="Verifying portal permissions..." fullScreen />
  }

  const role = profile?.role
  const canAccessPortalAdmin =
    role === 'administrator' || role === 'organization' || role === 'hr'

  if (!canAccessPortalAdmin) {
    return <Navigate to="/no-access" replace />
  }

  return <>{children}</>
}

export default PortalAdminGuard
