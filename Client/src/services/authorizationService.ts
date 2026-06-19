import { API_BASE_URL, getAuthHeaders } from '../api';
import type { CRMFeature, OrganizationPermission } from '../types/user';
import { validateFeatures } from '../utils/features';
import { validatePermissions } from '../utils/permissions';

export type OrgAuthMode = 'legacy_only' | 'shadow' | 'dual' | 'new_only';

export interface AuthorizationBundle {
  auth_mode: OrgAuthMode;
  system_role: string | null;
  account_class: string;
  designation_id: string | null;
  legacy_permissions: OrganizationPermission[];
  features: CRMFeature[];
}

interface AuthorizationApiResponse {
  success: boolean;
  data?: {
    auth_mode: OrgAuthMode;
    system_role: string | null;
    account_class: string;
    designation_id: string | null;
    legacy_permissions: string[];
    features: string[];
  };
  error?: string;
}

export async function fetchAuthorizationBundle(): Promise<AuthorizationBundle | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/v2/auth/permissions`, {
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      return null;
    }

    const json = (await response.json()) as AuthorizationApiResponse;
    if (!json.success || !json.data) {
      return null;
    }

    const permissions = validatePermissions(json.data.legacy_permissions ?? []);
    const features = validateFeatures(json.data.features ?? []);

    return {
      auth_mode: json.data.auth_mode,
      system_role: json.data.system_role,
      account_class: json.data.account_class,
      designation_id: json.data.designation_id,
      legacy_permissions: permissions,
      features,
    };
  } catch (error) {
    console.error('Error fetching authorization bundle:', error);
    return null;
  }
}

export function isEnforcedAuthMode(mode: OrgAuthMode | undefined): boolean {
  return mode === 'dual' || mode === 'new_only' || mode === 'shadow';
}
