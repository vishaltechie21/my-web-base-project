import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import { usePermissions } from './permissions-context'
import { getRoleBasedRoute } from '../../utils/roleBasedRoutes'
import { FEATURE_PERMISSION_BYPASS } from '../../utils/routeAccessConfig'
import { evaluateModuleAction } from '../../utils/moduleActionMap'
import { passesFeatureRouteGate } from '../../utils/featureAccess'
import type { CRMFeature, OrganizationPermission } from '../../types/user'
import Loader from '../Loader'

export interface AuthorizedRouteProps {
  children: ReactNode
  /** Legacy role allow-list; required when set, but never sufficient alone for feature/module routes */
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
 * Permission + feature first; role is required when allowedRoles is set but never grants access alone.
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

  if (!profile) {
    return fallback ?? <Navigate to="/login" replace />
  }

  const hasBypass = hasAnyPermission(bypassKeys, hasPermission)
  const hasRequired =
    requiredPermissions.length > 0 &&
    hasAnyPermission(requiredPermissions, hasPermission)
  const hasModuleAction =
    Boolean(module && action) &&
    evaluateModuleAction(module!, action!, hasPermission)

  const roleAllowed =
    !allowedRoles || allowedRoles.includes(profile.role)

  if (allowedRoles && !roleAllowed && !hasBypass) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  if (feature && !passesFeatureRouteGate(feature, hasFeature, hasPermission, bypassKeys)) {
    if (feature === 'units' && profile.role === 'organization') {
      // Bypass units feature check for org role
    } else {
      return fallback ?? <Navigate to={dashboardRoute} replace />
    }
  }

  if (module && action && !hasModuleAction && !hasBypass) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  if (requiredPermissions.length > 0) {
    const isExempt = permissionExemptRoles?.includes(profile.role) ?? false
    if (!isExempt && !hasRequired && !hasBypass) {
      return fallback ?? <Navigate to={dashboardRoute} replace />
    }
  }

  if (
    !feature &&
    !module &&
    requiredPermissions.length === 0 &&
    bypassKeys.length > 0 &&
    !hasBypass
  ) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  return <>{children}</>
}
