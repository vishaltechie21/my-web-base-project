import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useProfile } from '../../hooks/useProfile';
import {
  fetchAuthorizationBundle,
  getInitialBundleData,
  type AuthorizationBundle,
} from '../../services/authorizationService';
import { supabase } from '../../lib/supabase';
import { AuthorizationContext } from './authorization-context';
import { isEnforcedAuthMode } from '../../services/authorizationService';
import type { OrganizationPermission } from '../../types/user';
import { evaluateModuleAction } from '../../utils/moduleActionMap';

/**
 * Outermost authz context — must wrap PermissionProvider and FeatureProvider
 * (they read the server bundle via useAuthorization).
 * For legacy orgs, use useAuthorizationAccess() which merges bundle + PermissionProvider.
 */
export function AuthorizationProvider({ children }: { children: ReactNode }) {
  const { data: user, loading: profileLoading } = useProfile();
  const [bundle, setBundle] = useState<AuthorizationBundle | null>(getInitialBundleData);
  const [authLoading, setAuthLoading] = useState(() => !getInitialBundleData());
  const isAuthEnforced = bundle !== null && isEnforcedAuthMode(bundle.auth_mode);

  const hasLegacyPermission = useCallback(
    (permission: OrganizationPermission): boolean => {
      if (isAuthEnforced && bundle) {
        return bundle.legacy_permissions.includes(permission);
      }
      return false;
    },
    [isAuthEnforced, bundle]
  );

  const can = useCallback(
    (module: string, action: string): boolean => {
      if (!isAuthEnforced || !bundle) {
        return false;
      }
      return evaluateModuleAction(module, action, hasLegacyPermission);
    },
    [isAuthEnforced, bundle, hasLegacyPermission]
  );

  const loadAuthorization = useCallback(async () => {
    if (!user) {
      setBundle(null);
      setAuthLoading(false);
      return;
    }

    if (!getInitialBundleData()) {
      setAuthLoading(true);
    }
    try {
      const nextBundle = await fetchAuthorizationBundle();
      setBundle(nextBundle);
    } catch (error) {
      console.error('Error loading authorization bundle:', error);
      setBundle(null);
    } finally {
      setAuthLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAuthorization();
  }, [loadAuthorization]);

  useEffect(() => {
    if (!user) {
      return;
    }

    const channel = supabase
      .channel(`user-authorization-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${user.id}`,
        },
        () => {
          void loadAuthorization();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, loadAuthorization]);

  return (
    <AuthorizationContext.Provider
      value={{
        bundle,
        isLoading: profileLoading || authLoading,
        refreshAuthorization: loadAuthorization,
        hasLegacyPermission,
        can,
        isAuthEnforced,
      }}
    >
      {children}
    </AuthorizationContext.Provider>
  );
}
