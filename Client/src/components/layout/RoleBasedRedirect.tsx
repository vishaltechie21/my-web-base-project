import { Navigate, useLocation } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { hasRolePrefix, toCanonicalPath } from '@shared/utils/canonicalRoutes'
import { resolveHomeRoute } from '@shared/utils/resolveHomeRoute'

/**
 * Phase 3: redirects role-prefixed bookmark URLs to the canonical route tree.
 * Unknown paths fall back to the permission-first home route.
 */
export function RoleBasedRedirect() {
  const { data: profile } = useProfile()
  const location = useLocation()
  const { hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()
  const { can } = useAuthorizationAccess()

  const fullPath = `${location.pathname}${location.search}`

  if (hasRolePrefix(location.pathname)) {
    const canonical = toCanonicalPath(fullPath, profile?.role)
    if (canonical !== fullPath) {
      return <Navigate to={canonical} replace />
    }
  }

  const home = resolveHomeRoute(profile ?? null, hasPermission, hasFeature, can)
  return <Navigate to={home} replace />
}
