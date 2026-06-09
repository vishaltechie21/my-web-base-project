import { supabase } from '../config/database.js';
import type { AuthContext, OrgAuthMode } from './types.js';
import { inferAccountClassFromLegacyRole } from './accountClass.js';
import { mapLegacyRoleToSystemRole } from './systemRoleMap.js';
import { parseAuthMode } from './authMode.js';

interface UserAuthRow {
  id: string;
  role: string;
  system_role: string | null;
  account_class: string | null;
  organization_id: string | null;
  designation_id: string | null;
  permissions: string[] | null;
  features: string[] | null;
  is_approved: boolean | null;
}

const MANAGER_DEFAULT_MODULE_PERMISSIONS = [
  'module_access_leads',
  'module_access_deals',
  'module_access_calls',
  'module_access_tasks',
  'module_access_inventory',
  'module_access_team',
];

async function resolveEffectiveEntitlements(
  row: UserAuthRow
): Promise<{ permissions: string[]; features: string[] }> {
  const role = row.role ?? 'other';
  let permissions = Array.isArray(row.permissions) ? row.permissions.map(String) : [];
  let features = Array.isArray(row.features) ? row.features.map(String) : [];

  if ((role === 'manager' || role === 'agent') && row.organization_id) {
    const { data: orgUser } = await supabase
      .from('users')
      .select('permissions, features')
      .eq('id', row.organization_id)
      .eq('role', 'organization')
      .maybeSingle();

    const orgPermissions = Array.isArray(orgUser?.permissions)
      ? orgUser.permissions.map(String)
      : [];
    const orgFeatures = Array.isArray(orgUser?.features) ? orgUser.features.map(String) : [];

    permissions = Array.from(new Set([...permissions, ...orgPermissions]));

    if (role === 'manager') {
      const hasModulePerm = permissions.some((permission) => permission.startsWith('module_access_'));
      if (!hasModulePerm) {
        permissions = Array.from(new Set([...permissions, ...MANAGER_DEFAULT_MODULE_PERMISSIONS]));
      }
    }

    if (features.length === 0) {
      features = orgFeatures;
    }
  }

  if (role === 'hr' && features.length === 0) {
    features = ['hrms'];
  }

  return { permissions, features };
}

export async function loadAuthContext(
  userId: string,
  jwtRole?: string,
  jwtOrganizationId?: string | null
): Promise<AuthContext | null> {
  let data: UserAuthRow | null = null;

  const fullSelect = await supabase
    .from('users')
    .select(
      'id, role, system_role, account_class, organization_id, designation_id, permissions, features, is_approved'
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
  const { permissions, features } = await resolveEffectiveEntitlements(row);

  return {
    userId: row.id,
    userRole: legacyRole,
    systemRole,
    accountClass,
    organizationId: row.organization_id ?? jwtOrganizationId ?? null,
    designationId: row.designation_id ?? null,
    legacyRole,
    permissions,
    features,
    isApproved: row.is_approved,
  };
}

export async function getOrganizationAuthMode(organizationId: string | null): Promise<OrgAuthMode> {
  if (!organizationId) {
    return 'legacy_only';
  }

  const { data } = await supabase
    .from('organizations')
    .select('settings')
    .eq('id', organizationId)
    .maybeSingle();

  if (!data?.settings || typeof data.settings !== 'object') {
    return 'legacy_only';
  }

  const settings = data.settings as Record<string, unknown>;
  return parseAuthMode(settings.auth_mode);
}
