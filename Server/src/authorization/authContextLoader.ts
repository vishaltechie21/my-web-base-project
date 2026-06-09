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

  return {
    userId: row.id,
    userRole: legacyRole,
    systemRole,
    accountClass,
    organizationId: row.organization_id ?? jwtOrganizationId ?? null,
    designationId: row.designation_id ?? null,
    legacyRole,
    permissions: row.permissions ?? [],
    features: row.features ?? [],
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
