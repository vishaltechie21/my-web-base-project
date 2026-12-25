import { useEffect, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { toast } from 'react-toastify'
import Loader from '@shared/components/Loader'
import { usePermissions } from '@core/auth/permissions-context'
import { canOpenHospitalPath, resolveHospitalHome } from '@shared/utils/hospitalNav'

const HOSPITAL_ROOTS = ['/hospital', '/hospital/', '/hospital/dashboard']

function Redirect({ to, announce }: { to: string; announce: boolean }) {
  useEffect(() => {
    if (announce) {
      toast.info('Your login does not include that page', { toastId: 'hospital-no-access' })
    }
  }, [announce])
  return <Navigate to={to} replace />
}

/**
 * Sends people to a hospital screen they can use when they open one they
 * cannot. The server refuses the data either way; this saves them a page of
 * errors.
 */
export function HospitalAccessGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user, hasPermission, isLoading } = usePermissions()

  if (isLoading || !user) return <Loader label="Checking access..." embedded />

  const isRoot = pathname === '/hospital' || pathname === '/hospital/'
  if (!isRoot && canOpenHospitalPath(pathname, hasPermission)) return <>{children}</>

  // "Hospital" in every breadcrumb points at the dashboard, so being sent on
  // from there is normal and needs no message.
  return (
    <Redirect
      to={resolveHospitalHome(hasPermission) ?? '/no-access'}
      announce={!HOSPITAL_ROOTS.includes(pathname)}
    />
  )
}
