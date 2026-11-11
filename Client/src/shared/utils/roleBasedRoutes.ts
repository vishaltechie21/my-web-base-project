import type { CrmUserProfile } from '@shared/types/user'
import { getCanonicalRoute } from './canonicalRoutes'

/**
 * Gets the role-based URL prefix for a user role
 */
export function getRolePrefix(role: CrmUserProfile['role'] | undefined | null): string {
  switch (role) {
    case 'agent':
      return '/agent'
    case 'manager':
      return '/manager'
    case 'channel_partner':
      return '/channel-partner'
    case 'organization':
      return '/organization'
    case 'administrator':
      return '/superadmin'
    case 'other':
      return '/other'
    default:
      return ''
  }
}

/**
 * Generates a role-based route path
 * @param basePath - The base path (e.g., '/dashboard', '/leads')
 * @param role - The user's role
 * @returns The role-prefixed path (e.g., '/agent/dashboard', '/manager/leads')
 */
export function getRoleRoute(basePath: string, role: CrmUserProfile['role'] | undefined | null): string {
  const prefix = getRolePrefix(role)

  // Remove leading slash from basePath if present
  const cleanBasePath = basePath.startsWith('/') ? basePath.slice(1) : basePath

  // If no prefix needed, return original path
  if (!prefix) {
    return `/${cleanBasePath}`
  }

  return `${prefix}/${cleanBasePath}`
}

/**
 * Route mappings for common paths (base paths without role prefix)
 */
export const BASE_ROUTES = {
  dashboard: 'dashboard',
  leads: 'leads',
  'leads/create': 'leads/create',
  deals: 'deals',
  'deals/won': 'deals/won',
  'deals/lost': 'deals/lost',
  'deals/reopen': 'deals/reopen',
  'deals/reopen-requests': 'deals/reopen-requests',
  'deals/unit-release-requests': 'deals/unit-release-requests',
  'calls/history': 'calls/history',
  'calls/completed': 'calls/completed',
  'calls/missed': 'calls/missed',
  'tasks/open': 'tasks/open',
  'tasks/closed': 'tasks/closed',
  'team': 'team',
  'team/manager': 'team',
  projects: 'projects',
  'inventory/unit-release-requests': 'inventory/unit-release-requests',
  'integrations/ad-platforms': 'integrations/ad-platforms',
  'integrations/calling': 'integrations/calling',
  'integrations/website': 'integrations/website',
  'integrations/webhook': 'integrations/webhook',
  'rules/lead': 'rules/lead',
  organizations: 'organizations',
  'organizations/create': 'organizations/create',
  'organizations/tokens': 'organizations/tokens',
} as const

/**
 * Gets the correct route path based on role and route key
 */
export function getRoute(routeKey: keyof typeof BASE_ROUTES, role: CrmUserProfile['role'] | undefined | null): string {
  const basePath = BASE_ROUTES[routeKey]
  return getRoleRoute(basePath, role)
}

/**
 * Phase 3: returns canonical route paths (single URL tree for org members).
 * Role-prefixed bookmarks are handled by RoleBasedRedirect → toCanonicalPath.
 */
export function getRoleBasedRoute(
  path: string,
  role: CrmUserProfile['role'] | undefined | null
): string {
  return getCanonicalRoute(path, role)
}

/** Canonical list route for assignment rules (role-aware). */
export function getLeadManagementListRoute(
  role: CrmUserProfile['role'] | undefined | null
): string {
  return getRoleBasedRoute('/lead-management', role)
}

/** Canonical create route for assignment rules (role-aware). */
export function getLeadManagementCreateRoute(
  role: CrmUserProfile['role'] | undefined | null
): string {
  return getRoleBasedRoute('/lead-management/create', role)
}

/** Canonical edit route for assignment rules (role-aware). */
export function getLeadManagementEditRoute(
  ruleId: string,
  role: CrmUserProfile['role'] | undefined | null
): string {
  return getRoleBasedRoute(`/lead-management/edit/${ruleId}`, role)
}

