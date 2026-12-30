import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { CRMFeature, OrganizationPermission } from '@shared/types/user';
import { validateFeatures } from '@shared/utils/features';
import { setBlockedPermissions, validatePermissions } from '@shared/utils/permissions';

export type OrgAuthMode = 'legacy_only' | 'shadow' | 'dual' | 'new_only';

export interface AuthorizationBundle {
  auth_mode: OrgAuthMode;
  system_role: string | null;
  account_class: string;
  designation_id: string | null;
  legacy_permissions: OrganizationPermission[];
  features: CRMFeature[];
  /** Turned off for the whole organization by the administrator. Null: access was never set. */
  blocked_permissions?: string[] | null;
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
    blocked_permissions?: string[] | null;
  };
  error?: string;
}

function getInitialBundle(): { data: AuthorizationBundle | null; timestamp: number } | null {
  try {
    const raw = sessionStorage.getItem('cached_auth_bundle');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.data && Date.now() - parsed.timestamp < 300000) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

let inFlightBundlePromise: Promise<AuthorizationBundle | null> | null = null;
let cachedBundle: { data: AuthorizationBundle | null; timestamp: number } | null = getInitialBundle();
setBlockedPermissions(cachedBundle?.data?.blocked_permissions ?? null);
const BUNDLE_TTL_MS = 60000;

export function getInitialBundleData(): AuthorizationBundle | null {
  return cachedBundle?.data ?? null;
}

export function invalidateAuthorizationBundleCache(): void {
  cachedBundle = null;
  inFlightBundlePromise = null;
  setBlockedPermissions(null);
  try {
    sessionStorage.removeItem('cached_auth_bundle');
  } catch {
    // ignore
  }
}

export async function fetchAuthorizationBundle(forceFresh = false): Promise<AuthorizationBundle | null> {
  if (!forceFresh && cachedBundle) {
    const isFresh = Date.now() - cachedBundle.timestamp < BUNDLE_TTL_MS;
    if (isFresh) {
      return cachedBundle.data;
    }
  }

  if (inFlightBundlePromise) {
    return inFlightBundlePromise;
  }

  inFlightBundlePromise = (async () => {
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

      const result: AuthorizationBundle = {
        auth_mode: json.data.auth_mode,
        system_role: json.data.system_role,
        account_class: json.data.account_class,
        designation_id: json.data.designation_id,
        legacy_permissions: permissions,
        features,
        blocked_permissions: json.data.blocked_permissions ?? null,
      };

      setBlockedPermissions(result.blocked_permissions ?? null);
      cachedBundle = {
        data: result,
        timestamp: Date.now(),
      };
      try {
        sessionStorage.setItem('cached_auth_bundle', JSON.stringify(cachedBundle));
      } catch {
        // ignore
      }

      return result;
    } catch (error) {
      console.error('Error fetching authorization bundle:', error);
      return null;
    } finally {
      inFlightBundlePromise = null;
    }
  })();

  return inFlightBundlePromise;
}

export function isEnforcedAuthMode(mode: OrgAuthMode | undefined): boolean {
  return mode === 'dual' || mode === 'new_only' || mode === 'shadow';
}

