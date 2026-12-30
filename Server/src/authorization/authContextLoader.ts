import { supabase } from '../config/database.js';
import { TtlCache } from '../utils/ttlCache.js';
import type { AuthContext, OrgAuthMode } from './types.js';
import { inferAccountClassFromLegacyRole } from './accountClass.js';
import { mapLegacyRoleToSystemRole } from './systemRoleMap.js';
import { parseAuthMode } from './authMode.js';
import { readBlockedPermissions } from './blockedPermissions.js';
import { UserProvisioningService } from './UserProvisioningService.js';
import { resolveMemberEntitlements } from './roleEntitlementDefaults.js';

interface UserAuthRow {
  id: string;
  role: string;
  system_role: string | null;
  account_class: string | null;
  organization_id: string | null;
  designation_id: string | null;
  manager_id: string | null;
  permissions: string[] | null;
  features: string[] | null;
  is_approved: boolean | null;
}

const ORG_ENTITLEMENTS_TTL_MS = 5 * 60 * 1000;
const ORG_SETTINGS_TTL_MS = 5 * 60 * 1000;

const orgEntitlementsCache = new TtlCache<{ permissions: string[]; features: string[] }>(
  ORG_ENTITLEMENTS_TTL_MS
);
const orgSettingsCache = new TtlCache<{
  mode: OrgAuthMode;
  blockedPermissions: string[] | null;
  failed: boolean;
}>(ORG_SETTINGS_TTL_MS);

function getOrgEntitlements(
  organizationId: string
): Promise<{ permissions: string[]; features: string[] }> {
  return orgEntitlementsCache.get(organizationId, () =>
    UserProvisioningService.getOrganizationEntitlements(organizationId)
  );
}

/** The modules an organization has, from the same cache as its permissions. */
export async function getOrganizationFeatures(organizationId: string): Promise<string[]> {
  return (await getOrgEntitlements(organizationId)).features;
}

function resolveEffectiveEntitlements(
  row: UserAuthRow,
  orgEntitlements: { permissions: string[]; features: string[] } | null
): { permissions: string[]; features: string[] } {
  const role = row.role ?? 'other';
  const orgPerms = orgEntitlements?.permissions ?? [];
  const orgFeatures = orgEntitlements?.features ?? [];

  if (
    orgEntitlements &&
    (role === 'manager' || role === 'agent' || role === 'hr' || role === 'other')
  ) {
    return resolveMemberEntitlements({
      role,
      orgPermissions: orgPerms,
      orgFeatures: orgFeatures,
      userPermissions: row.permissions,
      userFeatures: row.features,
    });
  }

  const explicitPermissions = Array.isArray(row.permissions) ? row.permissions.map(String) : null;
  const explicitFeatures = Array.isArray(row.features) ? row.features.map(String) : null;

  return {
    permissions: UserProvisioningService.resolvePermissionsForRole(
      role,
      explicitPermissions,
      orgPerms
    ),
    features: UserProvisioningService.resolveFeaturesForRole(role, explicitFeatures, orgFeatures),
  };
}

const USER_AUTH_CONTEXT_TTL_MS = 45 * 1000; // 45 seconds TTL
const userAuthContextCache = new TtlCache<AuthContext | null>(USER_AUTH_CONTEXT_TTL_MS);

export function invalidateUserAuthContextCache(userId?: string): void {
  if (userId) {
    userAuthContextCache.delete(userId);
  } else {
    userAuthContextCache.clear();
  }
}

export function loadAuthContext(
  userId: string,
  jwtRole?: string,
  jwtOrganizationId?: string | null
): Promise<AuthContext | null> {
  return userAuthContextCache.get(
    userId,
    () => readAuthContext(userId, jwtRole, jwtOrganizationId),
    (ctx) => ctx !== null
  );
}

async function readAuthContext(
  userId: string,
  jwtRole?: string,
  jwtOrganizationId?: string | null
): Promise<AuthContext | null> {
  let data: UserAuthRow | null = null;

  const fullSelect = await supabase
    .from('users')
    .select(
      'id, role, system_role, account_class, organization_id, designation_id, manager_id, permissions, features, is_approved'
    )
    .eq('id', userId)
    .maybeSingle();

  if (fullSelect.error) {
    const basicSelect = await supabase
      .from('users')
      .select('id, role, organization_id, permissions, features, is_approved')
      .eq('id', userId)
      .maybeSingle();

    if (basicSelect.error || !basicSelect.data) {
      return null;
    }

    data = {
      ...(basicSelect.data as UserAuthRow),
      system_role: null,
      account_class: null,
      designation_id: null,
      manager_id: null,
    };
  } else {
    data = fullSelect.data as UserAuthRow | null;
  }

  if (!data) {
    return null;
  }

  const row = data;
  const legacyRole = row.role ?? jwtRole ?? 'other';
  const accountClass = (row.account_class as AuthContext['accountClass'])
    ?? inferAccountClassFromLegacyRole(legacyRole);
  const systemRole = (row.system_role as AuthContext['systemRole'])
    ?? mapLegacyRoleToSystemRole(legacyRole);

  let orgEntitlements: { permissions: string[]; features: string[] } | null = null;
  const orgIdForMerge =
    legacyRole === 'organization' ? row.id : row.organization_id;

  if (
    orgIdForMerge &&
    (legacyRole === 'manager' || legacyRole === 'agent' || legacyRole === 'hr' || legacyRole === 'other')
  ) {
    orgEntitlements = await getOrgEntitlements(String(orgIdForMerge));
  }

  const { permissions, features } = resolveEffectiveEntitlements(row, orgEntitlements);
  const blockedPermissions =
    orgIdForMerge && legacyRole !== 'administrator'
      ? (await getOrgSettings(String(orgIdForMerge))).blockedPermissions
      : null;

  const authContext: AuthContext = {
    userId: row.id,
    userRole: legacyRole,
    systemRole,
    accountClass,
    organizationId: row.organization_id ?? jwtOrganizationId ?? null,
    designationId: row.designation_id ?? null,
    managerId: row.manager_id ?? null,
    legacyRole,
    permissions: permissions.filter((permission) => !blockedPermissions?.includes(permission)),
    features,
    blockedPermissions,
    isApproved: row.is_approved,
  };

  return authContext;
}

function getOrgSettings(organizationId: string) {
  return orgSettingsCache.get(
    organizationId,
    async () => {
      const { data, error } = await supabase
        .from('organizations')
        .select('settings')
        .eq('id', organizationId)
        .maybeSingle();

      const settings = data?.settings;
      return {
        mode:
          settings && typeof settings === 'object'
            ? parseAuthMode((settings as Record<string, unknown>).auth_mode)
            : 'legacy_only',
        blockedPermissions: readBlockedPermissions(settings),
        failed: Boolean(error),
      };
    },
    // One failed query must not downgrade the organization for five minutes.
    (result) => !result.failed
  );
}

export async function getOrganizationAuthMode(organizationId: string | null): Promise<OrgAuthMode> {
  if (!organizationId) {
    return 'legacy_only';
  }
  return (await getOrgSettings(organizationId)).mode;
}

/** What the administrator switched off for the organization. */
export async function getOrganizationBlockedPermissions(organizationId: string | null): Promise<string[]> {
  return (organizationId && (await getOrgSettings(organizationId)).blockedPermissions) || [];
}

export function clearAuthorizationCaches(): void {
  userAuthContextCache.clear();
  orgEntitlementsCache.clear();
  orgSettingsCache.clear();
}
