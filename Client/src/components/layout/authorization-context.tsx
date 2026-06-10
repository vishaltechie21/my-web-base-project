import { createContext, useContext } from 'react';
import type { AuthorizationBundle } from '../../services/authorizationService';

export type AuthorizationContextValue = {
  bundle: AuthorizationBundle | null;
  isLoading: boolean;
  refreshAuthorization: () => Promise<void>;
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
