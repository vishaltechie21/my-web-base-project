import type { CrmUserProfile } from '@shared/types/user';

const ROLE_PREFIXES = [
  '/agent',
  '/manager',
  '/organization',
  '/superadmin',
  '/channel-partner',
  '/other',
] as const;

/** Maps role-prefixed path segments to canonical CRM paths (Phase 3 single tree). */
const ROLE_PATH_TO_CANONICAL: Record<string, string> = {
  '/agent/dashboard': '/dashboard',
  '/manager/dashboard': '/dashboard',
  '/other/dashboard': '/dashboard',
  '/agent/leads': '/leads',
  '/manager/leads': '/leads',
  '/other/leads': '/leads',
  '/organization/leads': '/leads',
  '/superadmin/leads': '/leads',
  '/channel-partner/leads': '/leads',
  '/agent/leads/create': '/leads/create-leads',
  '/manager/leads/create': '/leads/create-leads',
  '/organization/leads/create': '/leads/create-leads',
  '/agent/leads/import': '/leads/import',
  '/manager/leads/import': '/leads/import',
  '/agent/deals': '/deals',
  '/manager/deals': '/deals',
  '/organization/deals': '/deals',
  '/superadmin/deals': '/deals',
  '/channel-partner/deals': '/deals',
  '/agent/deals/won': '/deals/won',
  '/manager/deals/won': '/deals/won',
  '/organization/deals/won': '/deals/won',
  '/agent/deals/lost': '/deals/lost',
  '/manager/deals/lost': '/deals/lost',
  '/organization/deals/lost': '/deals/lost',
  '/agent/deals/reopen-requests': '/deals/reopen',
  '/manager/deals/reopen-requests': '/deals/reopen',
  '/organization/deals/reopen': '/deals/reopen',
  '/agent/deals/unit-release-requests': '/deals/unit-release-requests',
  '/manager/inventory/unit-release-requests': '/deals/unit-release-requests',
  '/manager/manage-inventory': '/manage-inventory',
  '/channel-partner/deals/unit-release-requests': '/deals/unit-release-requests',
  '/agent/calls/history': '/calls/history',
  '/manager/calls/history': '/calls/history',
  '/channel-partner/calls/history': '/calls/history',
  '/organization/calls/history': '/calls/history',
  '/organization/calls': '/calls',
  '/agent/calls/completed': '/calls/completed',
  '/manager/calls/completed': '/calls/completed',
  '/organization/calls/completed': '/calls/completed',
  '/agent/calls/missed': '/calls/missed',
  '/manager/calls/missed': '/calls/missed',
  '/organization/calls/missed': '/calls/missed',
  '/organization/calls/caller-desk': '/calls/caller-desk',
  '/organization/calls/ivr-wale': '/calls/ivr-wale',
  '/agent/tasks/open': '/activities',
  '/manager/tasks/open': '/activities',
  '/organization/tasks/open': '/activities',
  '/channel-partner/tasks/open': '/activities',
  '/agent/tasks/closed': '/activities/closed',
  '/manager/tasks/closed': '/activities/closed',
  '/organization/tasks/closed': '/activities/closed',
  '/agent/projects': '/projects',
  '/manager/projects': '/projects',
  '/organization/projects': '/projects',
  '/agent/inventory/overdue-units': '/inventory/overdue-units',
  '/manager/inventory/overdue-units': '/inventory/overdue-units',
  '/organization/inventory/overdue-units': '/inventory/overdue-units',
  '/superadmin/inventory/overdue-units': '/inventory/overdue-units',
  '/agent/inventory/overdue-price-units': '/inventory/overdue-price-units',
  '/manager/inventory/overdue-price-units': '/inventory/overdue-price-units',
  '/organization/inventory/overdue-price-units': '/inventory/overdue-price-units',
  '/manager/team': '/my-team',
  '/agent/team': '/my-team',
  '/other/my-team': '/my-team',
  '/organization/team': '/my-organization',
  '/manager/team/create': '/team/create',
  '/agent/team/create': '/team/create',
  '/other/team/create': '/team/create',
  '/organization/team/create': '/team/create',
  '/manager/lead-management': '/lead-management',
  '/other/lead-management': '/lead-management',
  '/organization/rules/lead': '/lead-management',
  '/manager/lead-management/create': '/lead-management/create',
  '/other/lead-management/create': '/lead-management/create',
  '/organization/rules/lead/create': '/lead-management/create',
  '/organization/integrations/ad-platforms': '/integrations/ad-platforms',
  '/organization/integrations/calling': '/integrations/calling',
  '/organization/integrations/website': '/integrations/website',
  '/organization/integrations/webhook': '/integrations/webhook',
  '/organization/integrations/whatsapp': '/integrations/whatsapp',
  '/organization/integrations/whatsapp/templates': '/integrations/whatsapp/templates',
  '/organization/integrations/whatsapp/conversations': '/integrations/whatsapp/conversations',
  '/organization/integrations/whatsapp/demo-chat': '/integrations/whatsapp/demo-chat',
};

/** Pages an administrator has under /superadmin. Everything else has one address for every role. */
const ADMINISTRATOR_PAGES = [
  '/dashboard',
  '/users',
  '/channel-partners',
  '/independent-team',
  '/analytics',
  '/leads',
  '/inventory/dashboard',
  '/inventory/overdue-units',
  '/inventory/overdue-price-units',
];

function stripQuery(path: string): { pathname: string; search: string } {
  const q = path.indexOf('?');
  if (q === -1) {
    return { pathname: path, search: '' };
  }
  return { pathname: path.slice(0, q), search: path.slice(q) };
}

export function hasRolePrefix(pathname: string): boolean {
  return ROLE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function shouldPreserveRolePrefixedPath(
  pathname: string,
  role?: CrmUserProfile['role'] | null
): boolean {
  if (role === 'administrator') {
    return (
      pathname.startsWith('/superadmin') ||
      pathname.startsWith('/organization/analytics/') ||
      pathname === '/organizations' ||
      pathname.startsWith('/organizations/')
    );
  }
  if (role === 'organization') {
    return (
      pathname === '/organization/dashboard' ||
      pathname.startsWith('/organization/integrations') ||
      pathname === '/organization/calls/live' ||
      pathname.startsWith('/organization/analytics') ||
      pathname === '/organization/channel-partners' ||
      pathname === '/organization/independent-team' ||
      pathname === '/organization/team/create'
    );
  }
  if (role === 'channel_partner') {
    return pathname.startsWith('/channel-partner');
  }
  return false;
}

/**
 * Converts a role-prefixed or legacy path to its canonical equivalent.
 * Top-tier roles (administrator, organization, channel_partner) keep org-specific prefixed paths.
 */
export function toCanonicalPath(
  path: string,
  role?: CrmUserProfile['role'] | null
): string {
  const { pathname, search } = stripQuery(path);

  if (shouldPreserveRolePrefixedPath(pathname, role)) {
    return `${pathname}${search}`;
  }

  if (ROLE_PATH_TO_CANONICAL[pathname]) {
    return `${ROLE_PATH_TO_CANONICAL[pathname]}${search}`;
  }

  const editMatch = pathname.match(
    /^\/(manager|other|organization)\/(?:lead-management|rules\/lead)\/edit\/([^/]+)$/
  );
  if (editMatch) {
    return `/lead-management/edit/${editMatch[2]}${search}`;
  }

  if (pathname.match(/^\/agent\/lead-management\/edit\/([^/]+)$/)) {
    const id = pathname.split('/').pop();
    return `/lead-management/edit/${id}${search}`;
  }

  for (const prefix of ROLE_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      const remainder = pathname.slice(prefix.length) || '/dashboard';
      const canonical = ROLE_PATH_TO_CANONICAL[`${prefix}${remainder}`];
      if (canonical) {
        return `${canonical}${search}`;
      }
      if (remainder.startsWith('/')) {
        return `${remainder}${search}`;
      }
      return `/${remainder}${search}`;
    }
  }

  return `${pathname}${search}`;
}

/** Phase 3 navigation: canonical path for sidebar/links (members use single tree). */
export function getCanonicalRoute(
  path: string,
  role?: CrmUserProfile['role'] | null
): string {
  const { pathname, search } = stripQuery(path);

  if (role === 'administrator') {
    if (
      ADMINISTRATOR_PAGES.includes(pathname) ||
      pathname === '/organizations' ||
      pathname.startsWith('/organizations/')
    ) {
      return `/superadmin${pathname}${search}`;
    }
  }

  if (role === 'organization') {
    if (pathname === '/dashboard') return `/organization/dashboard${search}`;
    if (pathname === '/my-organization') return `/organization/team${search}`;
    if (pathname === '/channel-partners' || pathname === '/independent-team') {
      return `/organization${pathname}${search}`;
    }
    if (pathname.startsWith('/integrations/')) {
      return `/organization${pathname}${search}`;
    }
    if (pathname === '/organization/calls/live' || pathname === '/calls/live') {
      return `/organization/calls/live${search}`;
    }
  }

  if (role === 'channel_partner') {
    if (pathname === '/dashboard') return `/channel-partner/dashboard${search}`;
  }

  return toCanonicalPath(path, role);
}
