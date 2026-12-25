import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useProfile } from '@shared/hooks/useProfile';
import {
  fetchAuthorizationBundle,
  getInitialBundleData,
  type AuthorizationBundle,
} from './authorizationService';
import { supabase } from '@core/supabase/client';
import { AuthorizationContext } from './authorization-context';
import { isEnforcedAuthMode } from './authorizationService';
import type { OrganizationPermission } from '@shared/types/user';
import { evaluateModuleAction } from '@shared/utils/moduleActionMap';
import { withTimeout } from '@core/http/api';

// App uses its own JWT session and an anonymous Supabase client, so RLS usually
// blocks realtime user updates. Turn this on only after Supabase auth is set up.
const ENABLE_REALTIME_AUTHZ = false;
const AUTHZ_TIMEOUT_MS = 10000;

/**
 * Outermost authz context — must wrap PermissionProvider and FeatureProvider
 * (they read the server bundle via useAuthorization).
 * For legacy orgs, use useAuthorizationAccess() which merges bundle + PermissionProvider.
 */
export function AuthorizationProvider({ children }: { children: ReactNode }) {
  const { data: user, loading: profileLoading } = useProfile();
  const userId = user?.id ?? null;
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
    if (!userId) {
      setBundle(null);
      setAuthLoading(false);
      return;
    }

    if (!getInitialBundleData()) {
      setAuthLoading(true);
    }
    try {
      const nextBundle = await withTimeout(
        fetchAuthorizationBundle(),
        AUTHZ_TIMEOUT_MS,
        'Authorization request',
      );
      setBundle(nextBundle);
    } catch (error) {
      console.error('Error loading authorization bundle:', error);
      setBundle(null);
    } finally {
      setAuthLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadAuthorization();
  }, [loadAuthorization]);

  useEffect(() => {
    if (!ENABLE_REALTIME_AUTHZ || !userId) {
      return;
    }

    const channel = supabase
      .channel(`user-authorization-${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${userId}`,
        },
        () => {
          void loadAuthorization();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, loadAuthorization]);

  const isLoading = profileLoading || authLoading;
  const value = useMemo(
    () => ({
      bundle,
      isLoading,
      refreshAuthorization: loadAuthorization,
      hasLegacyPermission,
      can,
      isAuthEnforced,
    }),
    [bundle, isLoading, loadAuthorization, hasLegacyPermission, can, isAuthEnforced]
  );

  return (
    <AuthorizationContext.Provider value={value}>
      {children}
    </AuthorizationContext.Provider>
  );
}