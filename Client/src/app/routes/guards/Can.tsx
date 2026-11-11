import type { ReactNode } from 'react';
import { useAuthorizationAccess } from '@core/auth/authorization-context';
import { evaluateModuleAction } from '@shared/utils/moduleActionMap';

export interface CanProps {
  module: string;
  action: string;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * Phase 3 permission gate — renders children when can(module, action) is true.
 * Uses server bundle when auth_mode is enforced; falls back to PermissionProvider.
 */
export function Can({ module, action, children, fallback = null }: CanProps) {
  const { hasLegacyPermission } = useAuthorizationAccess();
  const allowed = evaluateModuleAction(module, action, hasLegacyPermission);

  if (!allowed) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}
