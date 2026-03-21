import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import Loader from '../Loader'

interface RoleGuardProps {
  allowedRoles: string[]
  children: ReactNode
  fallback?: ReactNode
}

export function RoleGuard({ allowedRoles, children, fallback }: RoleGuardProps) {
  const { data: profile, loading } = useProfile()

  if (loading) {
    return <Loader label="Loading profile..." fullScreen />
  }

  if (!profile || !allowedRoles.includes(profile.role)) {
    const dashboardRoute = getRoleBasedRoute('/dashboard', profile?.role)
    return fallback || <Navigate to={dashboardRoute} replace />
  }

  return <>{children}</>
}
