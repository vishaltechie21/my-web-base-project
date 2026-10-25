import { supabase } from '../config/database.js';
import type { AuthContext, OrgAuthMode } from './types.js';
import { inferAccountClassFromLegacyRole } from './accountClass.js';
import { mapLegacyRoleToSystemRole } from './systemRoleMap.js';
import { parseAuthMode } from './authMode.js';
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
const AUTH_MODE_TTL_MS = 5 * 60 * 1000;

const orgEntitlementsCache = new Map<
  string,
  { permissions: string[]; features: string[]; expiresAt: number }
>();
const authModeCache = new Map<string, { mode: OrgAuthMode; expiresAt: number }>();

async function getOrgEntitlements(
  organizationId: string
): Promise<{ permissions: string[]; features: string[] }> {
  const cached = orgEntitlementsCache.get(organizationId);
  if (cached && cached.expiresAt > Date.now()) {
    return { permissions: cached.permissions, features: cached.features };
  }

  const entitlements = await UserProvisioningService.getOrganizationEntitlements(organizationId);
  orgEntitlementsCache.set(organizationId, {
    ...entitlements,
    expiresAt: Date.now() + ORG_ENTITLEMENTS_TTL_MS,
  });
  return entitlements;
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
const userAuthContextCache = new Map<string, { ctx: AuthContext; expiresAt: number }>();

export function invalidateUserAuthContextCache(userId?: string): void {
  if (userId) {
    userAuthContextCache.delete(userId);
  } else {
    userAuthContextCache.clear();
  }
}

export async function loadAuthContext(
  userId: string,
  jwtRole?: string,
  jwtOrganizationId?: string | null
): Promise<AuthContext | null> {
  const cached = userAuthContextCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.ctx;
  }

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

  const authContext: AuthContext = {
    userId: row.id,
    userRole: legacyRole,
    systemRole,
    accountClass,
    organizationId: row.organization_id ?? jwtOrganizationId ?? null,
    designationId: row.designation_id ?? null,
    managerId: row.manager_id ?? null,
    legacyRole,
    permissions,
    features,
    isApproved: row.is_approved,
  };

  userAuthContextCache.set(userId, { ctx: authContext, expiresAt: Date.now() + USER_AUTH_CONTEXT_TTL_MS });
  return authContext;
}

export async function getOrganizationAuthMode(organizationId: string | null): Promise<OrgAuthMode> {
  if (!organizationId) {
    return 'legacy_only';
  }

  const cached = authModeCache.get(organizationId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.mode;
  }

  const { data } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();

  let mode: OrgAuthMode = 'legacy_only';
  if (data?.settings && typeof data.settings === 'object') {
    const settings = data.settings as Record<string, unknown>;
    mode = parseAuthMode(settings.auth_mode);
  }

  authModeCache.set(organizationId, { mode, expiresAt: Date.now() + AUTH_MODE_TTL_MS });
  return mode;
}

export function clearAuthorizationCaches(): void {
  userAuthContextCache.clear();
  orgEntitlementsCache.clear();
  authModeCache.clear();
}
