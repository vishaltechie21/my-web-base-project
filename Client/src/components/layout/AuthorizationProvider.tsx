import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useProfile } from '../../hooks/useProfile';
import {
  fetchAuthorizationBundle,
  type AuthorizationBundle,
} from '../../services/authorizationService';
import { supabase } from '../../lib/supabase';
import { AuthorizationContext } from './authorization-context';

export function AuthorizationProvider({ children }: { children: ReactNode }) {
  const { data: user, loading: profileLoading } = useProfile();
  const [bundle, setBundle] = useState<AuthorizationBundle | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const loadAuthorization = useCallback(async () => {
    if (!user) {
      setBundle(null);
      setAuthLoading(false);
      return;
    }

    setAuthLoading(true);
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
      }}
    >
      {children}
    </AuthorizationContext.Provider>
  );
}
