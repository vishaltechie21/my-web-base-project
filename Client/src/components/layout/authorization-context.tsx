import { createContext, useContext, useCallback } from 'react';
import type { AuthorizationBundle } from '../../services/authorizationService';
import type { OrganizationPermission } from '../../types/user';
import { evaluateModuleAction } from '../../utils/moduleActionMap';
import { usePermissions } from './permissions-context';

export type AuthorizationContextValue = {
  bundle: AuthorizationBundle | null;
  isLoading: boolean;
  refreshAuthorization: () => Promise<void>;
  /** Phase 3: check legacy permission using server bundle when auth_mode is enforced */
  hasLegacyPermission: (permission: OrganizationPermission) => boolean;
  /** Phase 3: module.action permission check (e.g. can('leads', 'view')) */
  can: (module: string, action: string) => boolean;
  isAuthEnforced: boolean;
};

export const AuthorizationContext = createContext<AuthorizationContextValue | undefined>(
  undefined
);

export function useAuthorization(): AuthorizationContextValue {
  const ctx = useContext(AuthorizationContext);
  if (!ctx) {
    throw new Error('useAuthorization must be used within AuthorizationProvider');
  }
  return ctx;
}

/** Safe hook for optional authorization checks outside strict provider usage */
export function useAuthorizationAccess() {
  const authCtx = useContext(AuthorizationContext);
  const { hasPermission } = usePermissions();

  const hasLegacyPermission = useCallback(
    (permission: OrganizationPermission): boolean => {
      if (authCtx?.isAuthEnforced && authCtx.bundle) {
        if (authCtx.bundle.legacy_permissions.includes(permission)) {
          return true;
        }
        return hasPermission(permission);
      }
      return hasPermission(permission);
    },
    [authCtx, hasPermission]
  );

  const can = useCallback(
    (module: string, action: string): boolean => {
      return evaluateModuleAction(module, action, hasLegacyPermission);
    },
    [hasLegacyPermission]
  );

  return {
    bundle: authCtx?.bundle ?? null,
    isLoading: authCtx?.isLoading ?? false,
    isAuthEnforced: authCtx?.isAuthEnforced ?? false,
    hasLegacyPermission,
    can,
  };
}
