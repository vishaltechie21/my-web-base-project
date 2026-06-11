import type { CrmUserProfile } from '../types/user'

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
 * Helper to get role-based route for common paths
 * Handles special cases from the plan
 */
export function getRoleBasedRoute(
  path: string,
  role: CrmUserProfile['role'] | undefined | null
): string {
  // Remove query parameters for matching
  const pathWithoutQuery = path.split('?')[0]

  // If path already starts with a role prefix, return it as-is (avoid infinite loops)
  if (pathWithoutQuery.startsWith('/agent/') ||
    pathWithoutQuery.startsWith('/manager/') ||
    pathWithoutQuery.startsWith('/organization/') ||
    pathWithoutQuery.startsWith('/superadmin/')) {
    const query = path.includes('?') ? path.substring(path.indexOf('?')) : ''
    return `${pathWithoutQuery}${query}`
  }

  // Special mappings based on plan.txt
  const pathMappings: Record<string, Record<string, string>> = {
    '/dashboard': {
      agent: '/agent/dashboard',
      manager: '/manager/dashboard',
      channel_partner: '/channel-partner/dashboard',
      organization: '/organization/dashboard',
      administrator: '/superadmin/dashboard',
      other: '/other/dashboard',
    },
    '/leads': {
      agent: '/agent/leads',
      manager: '/manager/leads',
      channel_partner: '/channel-partner/leads',
      organization: '/organization/leads',
      administrator: '/superadmin/leads',
      other: '/leads',
    },
    '/leads/create-leads': {
      agent: '/agent/leads/create',
      manager: '/manager/leads/create',
      channel_partner: '/channel-partner/leads/create',
      organization: '/organization/leads/create',
    },
    '/leads/import': {
      agent: '/agent/leads/import',
      manager: '/manager/leads/import',
      organization: '/organization/leads/import',
    },
    '/leads/import/create-sample': {
      agent: '/agent/leads/import/create-sample',
      manager: '/manager/leads/import/create-sample',
      organization: '/organization/leads/import/create-sample',
    },
    '/deals': {
      agent: '/agent/deals',
      manager: '/manager/deals',
      channel_partner: '/channel-partner/deals',
      organization: '/organization/deals',
      administrator: '/superadmin/deals',
      other: '/deals',
    },
    '/deals/won': {
      agent: '/agent/deals/won',
      manager: '/manager/deals/won',
      channel_partner: '/channel-partner/deals/won',
      organization: '/organization/deals/won',
      administrator: '/superadmin/deals/won',
      other: '/deals/won',
    },
    '/deals/lost': {
      agent: '/agent/deals/lost',
      manager: '/manager/deals/lost',
      channel_partner: '/channel-partner/deals/lost',
      organization: '/organization/deals/lost',
      administrator: '/superadmin/deals/lost',
      other: '/deals/lost',
    },
    '/deals/reopen': {
      agent: '/agent/deals/reopen-requests',
      manager: '/manager/deals/reopen-requests',
      channel_partner: '/channel-partner/deals/reopen-requests',
      organization: '/organization/deals/reopen',
      administrator: '/superadmin/deals/reopen',
      other: '/deals/reopen',
    },
    '/deals/unit-release-requests': {
      agent: '/agent/deals/unit-release-requests',
      manager: '/manager/inventory/unit-release-requests',
      channel_partner: '/channel-partner/deals/unit-release-requests',
    },
    '/calls': {
      agent: '/agent/calls/history',
      manager: '/manager/calls/history',
      channel_partner: '/channel-partner/calls/history',
      organization: '/organization/calls',
      other: '/calls',
    },
    '/calls/completed': {
      agent: '/agent/calls/completed',
      manager: '/manager/calls/completed',
      channel_partner: '/channel-partner/calls/completed',
      organization: '/organization/calls/completed',
      other: '/calls/completed',
    },
    '/calls/missed': {
      agent: '/agent/calls/missed',
      manager: '/manager/calls/missed',
      channel_partner: '/channel-partner/calls/missed',
      organization: '/organization/calls/missed',
      other: '/calls/missed',
    },
    '/calls/caller-desk': {
      agent: '/calls/caller-desk',
      manager: '/calls/caller-desk',
      channel_partner: '/calls/caller-desk',
      organization: '/organization/calls/caller-desk',
      other: '/calls/caller-desk',
      administrator: '/calls/caller-desk',
    },
    '/calls/ivr-wale': {
      agent: '/calls/ivr-wale',
      manager: '/calls/ivr-wale',
      channel_partner: '/calls/ivr-wale',
      organization: '/organization/calls/ivr-wale',
      other: '/calls/ivr-wale',
      administrator: '/calls/ivr-wale',
    },
    '/activities': {
      agent: '/agent/tasks/open',
      manager: '/manager/tasks/open',
      channel_partner: '/channel-partner/tasks/open',
      organization: '/organization/tasks/open',
      administrator: '/activities',
      other: '/activities',
    },
    '/activities/closed': {
      agent: '/agent/tasks/closed',
      manager: '/manager/tasks/closed',
      channel_partner: '/channel-partner/tasks/closed',
      organization: '/organization/tasks/closed',
      administrator: '/activities/closed',
      other: '/activities/closed',
    },
    '/my-organization': {
      organization: '/organization/team',
    },
    '/manager/my-team': {
      manager: '/manager/team',
    },
    '/my-team': {
      manager: '/manager/team',
      agent: '/agent/team',
      other: '/other/my-team',
    },
    '/team/create': {
      manager: '/manager/team/create',
      agent: '/agent/team/create',
      other: '/other/team/create',
      organization: '/organization/team/create',
    },
    '/projects': {
      manager: '/manager/projects',
      organization: '/organization/projects',
      agent: '/agent/projects',
    },
    '/manager/unit-release-requests': {
      manager: '/manager/inventory/unit-release-requests',
    },
    '/inventory/overdue-units': {
      agent: '/agent/inventory/overdue-units',
      manager: '/manager/inventory/overdue-units',
      channel_partner: '/channel-partner/inventory/overdue-units',
      organization: '/organization/inventory/overdue-units',
      administrator: '/superadmin/inventory/overdue-units',
      other: '/inventory/overdue-units',
    },
    '/inventory/dashboard': {
      administrator: '/superadmin/inventory/dashboard',
    },
    '/inventory/overdue-price-units': {
      agent: '/agent/inventory/overdue-price-units',
      manager: '/manager/inventory/overdue-price-units',
      channel_partner: '/channel-partner/inventory/overdue-price-units',
      organization: '/organization/inventory/overdue-price-units',
      administrator: '/superadmin/inventory/overdue-price-units',
    },
    '/integrations/ad-platforms': {
      organization: '/organization/integrations/ad-platforms',
    },
    '/integrations/calling': {
      organization: '/organization/integrations/calling',
    },
    '/integrations/website': {
      organization: '/organization/integrations/website',
    },
    '/integrations/webhook': {
      organization: '/organization/integrations/webhook',
    },
    '/integrations/whatsapp': {
      organization: '/organization/integrations/whatsapp',
    },
    '/integrations/whatsapp/templates': {
      organization: '/organization/integrations/whatsapp/templates',
    },
    '/integrations/whatsapp/conversations': {
      organization: '/organization/integrations/whatsapp/conversations',
    },
    '/integrations/whatsapp/demo-chat': {
      organization: '/organization/integrations/whatsapp/demo-chat',
    },
    '/lead-management': {
      organization: '/organization/rules/lead',
      manager: '/manager/lead-management',
      other: '/other/lead-management',
      agent: '/lead-management',
    },
    '/lead-management/create': {
      organization: '/organization/rules/lead/create',
      manager: '/manager/lead-management/create',
      other: '/other/lead-management/create',
      agent: '/lead-management/create',
    },
    '/organizations': {
      administrator: '/superadmin/organizations',
    },
    '/organizations/new': {
      administrator: '/superadmin/organizations/alsdmlaiwwo4gdfogoenereo',
    },
    '/organizations/create': {
      administrator: '/superadmin/organizations/alsdmlaiwwo4gdfogoenereo',
    },
    '/organizations/tokens': {
      administrator: '/superadmin/organizations/tokens',
    },
    '/users': {
      administrator: '/superadmin/users',
    },
    '/organization-analytics': {
      organization: '/organization/analytics',
      administrator: '/superadmin/analytics',
    },
  }

  const mapping = pathMappings[pathWithoutQuery]
  if (mapping && role && mapping[role]) {
    // Preserve query parameters
    const query = path.includes('?') ? path.substring(path.indexOf('?')) : ''
    return `${mapping[role]}${query}`
  }

  // Assignment rule edit paths: /lead-management/edit/:ruleId
  const editMatch = pathWithoutQuery.match(/^\/lead-management\/edit\/([^/]+)$/)
  if (editMatch) {
    const ruleId = editMatch[1]
    const roleBases: Partial<Record<NonNullable<CrmUserProfile['role']>, string>> = {
      organization: '/organization/rules/lead',
      manager: '/manager/lead-management',
      other: '/other/lead-management',
      agent: '/lead-management',
    }
    const base = role && roleBases[role]
    const query = path.includes('?') ? path.substring(path.indexOf('?')) : ''
    if (base) {
      return `${base}/edit/${ruleId}${query}`
    }
    return `/lead-management/edit/${ruleId}${query}`
  }

  // Fallback to generic role prefix
  return getRoleRoute(pathWithoutQuery, role) + (path.includes('?') ? path.substring(path.indexOf('?')) : '')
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

