import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import Loader from '@shared/components/Loader'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { canOpenFactoryPath, resolveFactoryHome } from '@shared/utils/factoryNav'

/** Sends people to a factory screen they can use when they open one they cannot. */
export function FactoryAccessGuard({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { user, hasPermission, isLoading } = usePermissions()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()

  if (isLoading || featuresLoading || !user) return <Loader label="Checking access..." embedded />
  if (!hasFeature('factory')) return <Navigate to="/no-access" replace />
  if (canOpenFactoryPath(pathname, hasPermission)) return <>{children}</>
  return <Navigate to={resolveFactoryHome(hasPermission) ?? '/no-access'} replace />
}
