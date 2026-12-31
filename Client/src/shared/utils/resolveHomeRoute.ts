import type { CrmUserProfile, OrganizationPermission, CRMFeature } from '@shared/types/user';
import {
  canUserViewCallerDesk,
  canUserViewDeals,
  canUserViewIvrWale,
  canUserViewLeads,
  canUserViewOpenTasks,
} from './crmAccess';
import { canAccessFeatureModule } from './featureAccess';
import { canUserViewInventoryProjects } from './unitsAccess';
import { getCanonicalRoute } from './canonicalRoutes';
import { CRM_FEATURES } from './features';
import { resolveFactoryHome } from './factoryNav';
import { resolveHospitalHome } from './hospitalNav';

const CORE_CRM_FEATURES = CRM_FEATURES.filter((f) => f !== 'support_tickets');

type PermissionCheck = (permission: OrganizationPermission) => boolean;
type FeatureCheck = (feature: CRMFeature) => boolean;
type ModuleCheck = (module: string, action: string) => boolean;

/** True when user has employee self-service HRMS (feature flag or explicit profile row). */
export function hasPersonalHrmsEntitlement(
  profile: CrmUserProfile | null,
  hasFeature: FeatureCheck
): boolean {
  if (!profile) return false;
  if (hasFeature('personal_hrms')) return true;
  const userFeatures = profile.features;
  return Array.isArray(userFeatures) && userFeatures.includes('personal_hrms');
}

function isTopTierRole(role: CrmUserProfile['role'] | undefined): boolean {
  return (
    role === 'administrator' ||
    role === 'organization' ||
    role === 'channel_partner'
  );
}

/**
 * Permission-first home route for internal org members.
 * Top-tier roles keep role-prefixed dashboards; partners unchanged.
 */
export function resolveHomeRoute(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): string {
  if (!profile) {
    return '/login';
  }

  if (profile.role === 'administrator') {
    return '/superadmin/dashboard';
  }
  if (profile.role === 'organization') {
    const hasAnyCrmFeature = CORE_CRM_FEATURES.some((f) => hasFeature(f));
    if (hasAnyCrmFeature) {
      return '/organization/dashboard';
    }
    if (hasFeature('hrms')) {
      return '/hrms';
    }
    if (hasFeature('hospital')) {
      return resolveHospitalHome(hasPermission) ?? '/no-access';
    }
    if (hasFeature('factory')) {
      return resolveFactoryHome(hasPermission) ?? '/no-access';
    }
    return '/no-access';
  }
  if (profile.role === 'channel_partner') {
    return '/channel-partner/dashboard';
  }

  if (profile.role === 'hr') {
    return '/hrms';
  }

  const candidates: Array<{ allowed: boolean; path: string }> = [
    {
      allowed: canUserViewLeads(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/dashboard', profile.role),
    },
    {
      allowed: canUserViewInventoryProjects(profile, hasPermission, hasFeature, can),
      path: getCanonicalRoute('/projects', profile.role),
    },
    {
      allowed:
        canAccessFeatureModule('units', hasFeature, hasPermission) &&
        (hasPermission('module_access_inventory') || hasPermission('access_inventory_dashboard')),
      path: getCanonicalRoute('/inventory/dashboard', profile.role),
    },
    {
      allowed: canUserViewDeals(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/deals', profile.role),
    },
    {
      allowed: canUserViewOpenTasks(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/activities', profile.role),
    },
    {
      allowed:
        canUserViewCallerDesk(profile, hasPermission, hasFeature) ||
        canUserViewIvrWale(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/calls', profile.role),
    },
    {
      allowed: canAccessFeatureModule('assignment_rules', hasFeature, hasPermission),
      path: getCanonicalRoute('/lead-management', profile.role),
    },
    {
      allowed: canAccessFeatureModule('team_management', hasFeature, hasPermission),
      path: getCanonicalRoute('/my-team', profile.role),
    },
    {
      // Ahead of HRMS, so a nurse who can also see their own attendance still
      // lands on their hospital work.
      allowed: canAccessHospitalModule(profile, hasPermission, hasFeature),
      path: resolveHospitalHome(hasPermission) ?? '/no-access',
    },
    {
      allowed: canAccessFactoryModule(profile, hasPermission, hasFeature),
      path: resolveFactoryHome(hasPermission) ?? '/no-access',
    },
    {
      allowed:
        hasFeature('personal_hrms') ||
        (hasFeature('hrms') &&
          (hasPermission('module_access_hrms') ||
            hasPermission('view_employees') ||
            hasPermission('manage_attendance') ||
            hasPermission('manage_manual_attendance'))),
      path: '/hrms',
    },    {
      allowed:
        hasPermission('module_access_support_tickets') ||
        hasPermission('access_support_tickets') ||
        hasPermission('create_support_ticket') ||
        hasPermission('resolve_support_ticket'),
      path: '/support-tickets',
    },
  ];

  for (const { allowed, path } of candidates) {
    if (allowed) {
      return path;
    }
  }

  return '/no-access';
}

/** First CRM module route (never HRMS). Used by CRM toggle / module switch. */
export function resolveCrmEntryRoute(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): string {
  if (!profile) {
    return '/login';
  }

  const crmCandidates: Array<{ allowed: boolean; path: string }> = [
    {
      allowed: canUserViewLeads(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/dashboard', profile.role),
    },
    {
      allowed: canUserViewInventoryProjects(profile, hasPermission, hasFeature, can),
      path: getCanonicalRoute('/projects', profile.role),
    },
    {
      allowed:
        canAccessFeatureModule('units', hasFeature, hasPermission) &&
        (hasPermission('module_access_inventory') || hasPermission('access_inventory_dashboard')),
      path: getCanonicalRoute('/inventory/dashboard', profile.role),
    },
    {
      allowed: canUserViewDeals(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/deals', profile.role),
    },
    {
      allowed: canUserViewOpenTasks(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/activities', profile.role),
    },
    {
      allowed:
        canUserViewCallerDesk(profile, hasPermission, hasFeature) ||
        canUserViewIvrWale(profile, hasPermission, hasFeature),
      path: getCanonicalRoute('/calls', profile.role),
    },
    {
      allowed: canAccessFeatureModule('assignment_rules', hasFeature, hasPermission),
      path: getCanonicalRoute('/lead-management', profile.role),
    },
    {
      allowed: canAccessFeatureModule('team_management', hasFeature, hasPermission),
      path: getCanonicalRoute('/my-team', profile.role),
    },
  ];

  for (const { allowed, path } of crmCandidates) {
    if (allowed) {
      return path;
    }
  }

  return '/no-access';
}

export function resolveDashboardRoute(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): string {
  if (!profile) {
    return '/login';
  }

  if (isTopTierRole(profile.role)) {
    return resolveHomeRoute(profile, hasPermission, hasFeature, can);
  }

  if (canAccessCrmModule(profile, hasPermission, hasFeature, can)) {
    return getCanonicalRoute('/dashboard', profile.role);
  }

  return resolveHomeRoute(profile, hasPermission, hasFeature, can);
}

export function canAccessHrmsModule(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck
): boolean {
  if (!profile) return false;
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return hasFeature('hrms');
  }
  if (profile.role === 'hr') {
    return true;
  }

  // Personal HRMS: allows employees to access their own attendance, leaves,
  // performance, tasks etc. without full HRMS admin rights.
  if (hasPersonalHrmsEntitlement(profile, hasFeature)) {
    return true;
  }

  const userFeatures = profile.features as CRMFeature[] | undefined;
  if (
    (profile.role === 'manager' ||
      profile.role === 'agent' ||
      profile.role === 'other') &&
    Array.isArray(userFeatures) &&
    userFeatures.length > 0
  ) {
    const hasExplicitHrms =
      userFeatures.includes('hrms') ||
      userFeatures.includes('personal_hrms') ||
      userFeatures.some((f) => f.startsWith('hrms_'));
    if (!hasExplicitHrms) {
      return false;
    }
  }

  return (
    hasFeature('hrms') &&
    (hasPermission('module_access_hrms') ||
      hasPermission('view_employees') ||
      hasPermission('manage_attendance') ||
      hasPermission('manage_manual_attendance') ||
      hasPermission('approve_leaves'))
  );
}

/**
 * Hospital module access.
 *
 * Everyone needs a hospital screen they can open: holding only, say, pharmacy
 * rights is enough to get in, and the guard and the server narrow it from
 * there. Staff also need the `hospital` feature; for owners and administrators
 * the permission check already accounts for it.
 */
export function canAccessHospitalModule(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck
): boolean {
  if (!profile) return false;

  const isOwner = profile.role === 'administrator' || profile.role === 'organization';
  if (!isOwner && !hasFeature('hospital')) return false;

  return resolveHospitalHome(hasPermission) !== null;
}

/** Factory module access. An administrator belongs to no factory, so has none to open. */
export function canAccessFactoryModule(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck
): boolean {
  if (!profile || profile.role === 'administrator' || !hasFeature('factory')) return false;
  return resolveFactoryHome(hasPermission) !== null;
}

/**
 * True for a login that has the Hospital module and nothing to switch to: every
 * other part of the app is closed to it.
 */
export function isLimitedToHospital(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  return (
    profile?.role !== 'administrator' &&
    canAccessHospitalModule(profile, hasPermission, hasFeature) &&
    !canAccessCrmModule(profile, hasPermission, hasFeature, can) &&
    !canAccessHrmsModule(profile, hasPermission, hasFeature) &&
    !canAccessFactoryModule(profile, hasPermission, hasFeature)
  )
}

export function canAccessCrmModule(
  profile: CrmUserProfile | null,
  hasPermission: PermissionCheck,
  hasFeature: FeatureCheck,
  can: ModuleCheck
): boolean {
  if (!profile) return false;
  if (profile.role === 'hr') {
    return false;
  }
  if (profile.role === 'organization') {
    return CORE_CRM_FEATURES.some((f) => hasFeature(f));
  }
  if (profile.role === 'administrator') {
    return true;
  }

  return (
    canUserViewLeads(profile, hasPermission, hasFeature) ||
    canUserViewDeals(profile, hasPermission, hasFeature) ||
    canUserViewOpenTasks(profile, hasPermission, hasFeature) ||
    canUserViewCallerDesk(profile, hasPermission, hasFeature) ||
    canUserViewIvrWale(profile, hasPermission, hasFeature) ||
    canUserViewInventoryProjects(profile, hasPermission, hasFeature, can) ||
    canAccessFeatureModule('assignment_rules', hasFeature, hasPermission) ||
    canAccessFeatureModule('team_management', hasFeature, hasPermission) ||
    canAccessFeatureModule('integrations', hasFeature, hasPermission) ||
    canAccessFeatureModule('analytics', hasFeature, hasPermission)
  );
}
