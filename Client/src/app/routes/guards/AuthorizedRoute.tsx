import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { FEATURE_PERMISSION_BYPASS } from '@shared/utils/routeAccessConfig'
import { evaluateModuleAction } from '@shared/utils/moduleActionMap'
import { ownerOpensModule } from '@shared/utils/permissions'
import { passesFeatureRouteGate, isPersonalHrmsSelfServiceFeature } from '@shared/utils/featureAccess'
import { hasPersonalHrmsEntitlement, resolveDashboardRoute } from '@shared/utils/resolveHomeRoute'
import type { CRMFeature, OrganizationPermission } from '@shared/types/user'
import Loader from '@shared/components/Loader'

export interface AuthorizedRouteProps {
  children: ReactNode
  /** @deprecated Phase 3: no longer enforced — access is permission/feature/module only */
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
 * Permission + feature first; role allow-lists are ignored (Phase 3).
 */
export function AuthorizedRoute({
  children,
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
  const { can } = useAuthorizationAccess()

  const explicitBypass = resolvePermissionList(permissionBypass)
  const featureBypass = resolveFeatureBypass(feature)
  const bypassKeys =
    explicitBypass.length > 0 ? explicitBypass : featureBypass
  const requiredPermissions = resolvePermissionList(permissions)

  if (!profile && (profileLoading || featuresLoading || permissionsLoading)) {
    return <Loader label="Loading access..." embedded />
  }

  if (!profile) {
    return fallback ?? <Navigate to="/login" replace />
  }

  // An administrator manages every organization, so no page is closed to them.
  if (profile.role === 'administrator') {
    return <>{children}</>
  }

  const hasPersonalHrms = hasPersonalHrmsEntitlement(profile, hasFeature)
  const isPersonalSelfService =
    hasPersonalHrms && (!feature || isPersonalHrmsSelfServiceFeature(feature))
  const dashboardRoute =
    redirectTo ??
    (hasPersonalHrms ? '/hrms' : resolveDashboardRoute(profile, hasPermission, hasFeature, can))

  const hasBypass = hasAnyPermission(bypassKeys, hasPermission)
  const hasRequired =
    requiredPermissions.length > 0 &&
    hasAnyPermission(requiredPermissions, hasPermission)
  const hasModuleAction =
    Boolean(module && action) &&
    evaluateModuleAction(module!, action!, hasPermission)

  const ownerOpens = feature !== undefined && profile.role === 'organization' && ownerOpensModule(feature, hasFeature)

  if (feature && !passesFeatureRouteGate(feature, hasFeature, hasPermission, bypassKeys)) {
    if (feature === 'units' && ownerOpens) {
      // Bypass units feature check for org role
    } else if (feature === 'integrations' && ownerOpens) {
      // Bypass integrations feature check for org role
    } else if (feature === 'support_tickets' && (profile.role === 'organization' || hasPermission('module_access_support_tickets') || hasPermission('access_support_tickets') || hasPermission('create_support_ticket') || hasPermission('resolve_support_ticket'))) {
      // Bypass support_tickets feature gate for organization role and any user with support ticket permissions
    } else if (feature === 'hrms_payroll' && (ownerOpens || profile.role === 'hr' || hasPermission('manage_payroll_management') || hasPermission('view_payroll') || hasPermission('configure_payroll') || hasPermission('generate_payroll') || hasPermission('approve_payroll_admin') || hasPermission('approve_payroll_org'))) {
      // Bypass hrms_payroll feature check for organization, hr, or users with payroll permissions
    } else {
      return fallback ?? <Navigate to={dashboardRoute} replace />
    }
  }

  if (module && action && !hasModuleAction && !hasBypass) {
    return fallback ?? <Navigate to={dashboardRoute} replace />
  }

  if (requiredPermissions.length > 0) {
    const isExempt = permissionExemptRoles?.includes(profile.role) ?? false
    if (!isExempt && !hasRequired && !hasBypass && !isPersonalSelfService) {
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
