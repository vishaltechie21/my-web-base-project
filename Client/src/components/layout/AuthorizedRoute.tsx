import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { FEATURE_PERMISSION_BYPASS } from '../../utils/routeAccessConfig'
import { evaluateModuleAction } from '../../utils/moduleActionMap'
import type { CRMFeature, OrganizationPermission } from '../../types/user'
import Loader from '../Loader'

export interface AuthorizedRouteProps {
  children: ReactNode
  /** Legacy role allow-list; omit to skip role check. Users with matching permissions bypass this. */
  allowedRoles?: string[]
  /** Org feature module gate */
  feature?: CRMFeature
  /** Permission(s) that satisfy access (any match) */
  permissions?: OrganizationPermission | OrganizationPermission[]
  /** Alias used by FeatureGuard — permissions that bypass feature requirement */
  permissionBypass?: OrganizationPermission | OrganizationPermission[]
  /** Roles that skip the permissions requirement (e.g. organization for integrations) */
  permissionExemptRoles?: string[]
  /** Canonical module.action gate (uses moduleActionMap) */
  module?: string
  action?: string
  fallback?: ReactNode
  redirectTo?: string
}

function resolvePermissionList(
  permissions?: OrganizationPermission | OrganizationPermission[]
): OrganizationPermission[] {
  if (!permissions) {
    return []
  }
  return Array.isArray(permissions) ? permissions : [permissions]
}

function hasAnyPermission(
  keys: OrganizationPermission[],
  check: (permission: OrganizationPermission) => boolean
): boolean {
  return keys.length > 0 && keys.some((key) => check(key))
}

function resolveFeatureBypass(feature?: CRMFeature): OrganizationPermission[] {
  if (!feature) {
    return []
  }
  return FEATURE_PERMISSION_BYPASS[feature] ?? []
}

/**
 * Phase 3 route guard: permission + feature first; role is a fallback for legacy parity.
 * Users with explicit permission bypass keys may access routes even when their role is
 * not listed in allowedRoles.
 */
export function AuthorizedRoute({
  children,
  allowedRoles,
  feature,
  permissions,
  permissionBypass,
  permissionExemptRoles,
  module,
  action,
  fallback,
  redirectTo,
}: AuthorizedRouteProps) {
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasFeature, isLoading: featuresLoading } = useFeatures()
  const { hasPermission, isLoading: permissionsLoading } = usePermissions()

  const explicitBypass = resolvePermissionList(permissionBypass)
  const featureBypass = resolveFeatureBypass(feature)
  const bypassKeys =
    explicitBypass.length > 0 ? explicitBypass : featureBypass
  const requiredPermissions = resolvePermissionList(permissions)
  const dashboardRoute =
    redirectTo ?? getRoleBasedRoute('/dashboard', profile?.role)

  if (profileLoading || featuresLoading || permissionsLoading) {
    return <Loader label="Loading access..." fullScreen />
  }

  const hasBypass = hasAnyPermission(bypassKeys, hasPermission)
  const hasRequired =
    requiredPermissions.length > 0 &&
    hasAnyPermission(requiredPermissions, hasPermission)
  const hasModuleAction =
    Boolean(module && action) &&
    evaluateModuleAction(module!, action!, hasPermission)

  const permissionGrantsRoute = hasBypass || hasRequired || hasModuleAction

  const roleAllowed =
    !allowedRoles || (profile !== null && allowedRoles.includes(profile.role))

  if (allowedRoles && profile && !roleAllowed && !permissionGrantsRoute) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  if (module && action && !hasModuleAction && !roleAllowed) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  if (feature) {
    const featureOk = hasFeature(feature) || hasBypass
    if (!featureOk) {
      return fallback ?? <Navigate to={dashboardRoute} replace />
    }
  }

  if (requiredPermissions.length > 0 && profile) {
    const isExempt = permissionExemptRoles?.includes(profile.role) ?? false
    if (!isExempt && !hasRequired && !roleAllowed) {
      return fallback ?? <Navigate to={dashboardRoute} replace />
    }
  } else if (
    !feature &&
    !allowedRoles &&
    bypassKeys.length > 0 &&
    !hasBypass
  ) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  return <>{children}</>
}
